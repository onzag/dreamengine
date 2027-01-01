declare type PromiseOrNot<T> = T | Promise<T>;

declare type DEInferenceSummary = string | number | boolean | null | DEInferenceSummary[] | { [key: string]: DEInferenceSummary };

declare type DECharacterTier = "insect" | "critter" | "human" | "apex" | "street_level" | "block_level" | "city_level" | "country_level" | "continental" | "planetary" | "stellar" | "galactic" | "universal" | "multiversal" | "limitless";

declare interface DEMinimalCharacterReference {
    /**
     * The unique identifier of the character, this is used to identify the character in the world and in the story, it should be unique across all characters
     * and should not be changed once set, as it is used to identify the character in the world and in the story
     */
    id: string;
    /**
     * This is an id given by the script to identify the character so it can be reclaimed by the script, this is also unique like the id
     * but it is a much more complex id that is not meant to be human readable, and it is meant to identify the owner script plus a character id
     * from that script, the script should guarantee that the scriptGivenId is the same each time it is executed for the same character
     * 
     * The scriptGivenId is generated automatically by the newCharacter function which assigns the owner script and uses the name as an unique identifier
     */
    scriptGivenId: string;
    /**
     * Similar to scriptGivenId but just the owner script id, this is used to identify the owner script of the character, this is useful for scripts that want to identify their own characters and not others
     * 
     * Here you should pass `engine.script` determines the script that generated and owns this character and manages it
     */
    script: string;
    /**
     * Arbitrary metadata attached to the character
     */
    metadata: Record<string, any>;
    /**
     * Name of the character
     */
    name: string;
    /**
     * The name of the character when they are unknown to another, this is used for the player to refer to the character when they are unknown, for example "Mysterious Stranger" or "Unknown Person"
     */
    unknownName: string;
    /**
     * The name of the character when they have forgotten their own name, a form of a generic, but they use to refer to themselves
     * within their own perspective, usually unknownName is like "stranger", this could be something more like "unnamed person" instead
     */
    unknownSelfName: string;
    /**
     * Whether the character starts not knowing their own name, lacking an identity, this is useful for characters that are amnesiac or have lost their memory
     */
    startsWithoutName: boolean;
    /**
     * Biological sex of the character
     */
    sex: "male" | "female" | "intersex" | "none";
    /**
     * Gender perception of the character, specify
     * what the character is perceived as, this affects other characters perception of the character
     * 
     * A number, 0.0 is male, 1.0 is female, and 0.5 is ambiguous
     */
    genderAppearance: number;
    /**
     * Gender perception of the character, but only for other species than our character
     * humanoid nevertheless is treated as the same group
     * 
     * Eg. if your character is a human and the other character is a cat, then the genderAppearanceByExternals will be used to determine how the cat perceives the human's gender
     * if your character is a human and the other is an elf (both humanoid) then the genderAppearance will be used to determine how the elf perceives the human's gender
     */
    genderAppearanceByExternals: number;
    /**
     * Pronouns of the character, this will be respected only by narrators
     */
    pronouns: "male" | "female" | "ambiguous" | "object";
    /**
     * Clothing of the character, "auto" and variants means the world will automatically handle clothing
     */
    clothing: "auto-tight" | "auto-loose" | "auto" | "custom";
    /**
     * Height in centimeters
     */
    heightCm: number;
    /**
     * Weight in kilograms
     */
    weightKg: number;
    /**
     * Age in years
     */
    ageYears: number;
    /**
     * Maximum carrying capacity in liters
     */
    carryingCapacityLiters: number;
    /**
     * Maximum carrying capacity in kilograms
     */
    carryingCapacityKg: number;
    /**
     * Daily caloric needs in calories
     */
    maintenanceCaloriesPerDay: number;
    /**
     * Maximum range of locomotion in meters
     */
    rangeMeters: number;
    /**
     * Maximum speed of locomotion in meters per second
     */
    locomotionSpeedMetersPerSecond: number;
    /**
     * Daily hydration needs in liters
     */
    maintenanceHydrationLitersPerDay: number;
    /**
     * Short description of the character, assume they may have accessories
     * or clothes on them but it must not detail those
     */
    shortDescription: string;
    /**
     * Short description when the character is top naked, this is added
     * to the end of the shortDescription when the character is top naked
     */
    shortDescriptionTopNakedAdd: string | null;
    /**
     * Short description when the character is bottom naked, this is added
     * to the end of the shortDescription when the character is bottom naked
     */
    shortDescriptionBottomNakedAdd: string | null;

    /**
     * A number from 0 to 1 that represents how likely the character is to perform stealthy actions or behaviours
     * higher means more likely to perform stealthy actions, this is useful for characters that are sneaky or like to hide
     * 
     * Used in the following scenarios:
     * - When a character performs a robbery, the LLM checks the characters that were interacted to see if they noticed; for the rest of the characters that were not with
     * the character, the engine uses their stealth score to see if they noticed the robbery or not, higher stealth means less likely to notice
     */
    stealth: number;

    /**
     * A number from 0 to 1 that represents how likely the character is to perform perceptive actions or behaviours
     * higher means more likely to perform perceptive actions, this is useful for characters that are observant or like to pay attention to details
     * 
     * Used in the following scenarios:
     * - When a character performs a robbery, and the character is deemed as noticing (aka passes the stealth check), then the engine uses their perception score to see
     * if they actually noticed the robbery or just noticed that something happened but couldn't tell what, higher perception means more likely to actually notice the robbery and identify the robbery
     */
    perception: number;

    /**
     * A number from 0 to 1 that represents how likely is the character to pay attention to their surroundings and remember things
     * a number from 0.3 to 0.5 is recommended for a standard human character
     * 1 will be perfect attention
     * 0.1 or less will cause ADHD like behaviour, but only on forgetfulness of things; it does not replace
     * specifying the character as ADHD, because this establishes their internal memory system
     */
    attention: number;

    /**
     * Whether the character can read thoughts, this is useful for characters that are telepathic or have psychic abilities
     */
    canReadThoughts?: boolean;

    /**
     * A number from 0 to 1 that represents how attractive the character is, higher means more attractive and more likely to be approached by other characters and have romantic interactions, this is useful for characters that are meant to be charming or have a strong romantic appeal, it can also affect how other characters perceive them and interact with them in social situations
     */
    attractiveness: number;

    /**
     * A number from 0 to 1 that represents how charismatic the character is, higher means more charismatic and more likely to influence other characters and have strong social interactions, this is useful for characters that are meant to be leaders or have a strong social presence, it can also affect how other characters perceive them and interact with them in social situations
     */
    charisma: number;

    /**
     * A power scale string that represents the overall power level of the character
     * 
     * TODO implement combat system
     */
    tier: DECharacterTier;
    /**
     * The power scale string that represents the apparent power level of the character and how
     * characters perceive their power level
     * 
     * TODO implement this in description
     */
    apparentTier?: DECharacterTier;
    /**
     * The numeric value on the power scale compared to others in the same power scale
     * A number from 0 to 100, where 0 it means barely makes it and 100 means in peak condition
     * this is used for probabilities to compare how characters fare against each other, provided they are in the same power scale
     * if they are in a different power scale, the higher power scale wins regardless
     * 
     * A character 1 power scale below can hurt one a power level above, but they cannot really
     * properly damage them, they can only annoy them or cause minor inconveniences, but not really cause them harm; for example, a human can hurt an apex character, but they cannot really damage them, they can only annoy them or cause minor inconveniences, but not really cause them harm
     * 
     * Note this is only true while disarmed
     * 
     * TODO implement power scales in interactions
     */
    tierValue: number;
    /**
     * The numeric value on the power scale that represents the apparent power level of the character and how other character percieve their power
     * level, not what really is
     */
    apparentTierValue?: number;
    /**
     * A 0 to 1 number that represents how fast the character can grow on their power scale, this is used to determine how much they grow after certain interactions or events, higher means faster growth
     * 0.25 is recommended for a standard human character
     * 0.5 to 1 is recommended for characters that grow fast, like shonen manga protagonists
     */
    powerGrowthRate: number;

    /**
     * Species of the character, used for social simulation to determine interactions and preferences based on species, for example, a human character may have different preferences and interactions with other human characters compared to non-human characters, this can also be used to create interesting dynamics and relationships between characters of different species
     */
    species: string;
    /**
     * Type of species of the character
     */
    speciesType: "humanoid" | "feral" | "animal";
    /**
     * The race of the character, used for social simulation to determine interactions and preferences based on race
     */
    race: string | null;
    /**
     * List of groups or social categories that this characters belongs to
     */
    groupBelonging: string[];
    /**
     * Whether the character has any form of blindness, this is useful for characters that are visually impaired or have a disability that affects their vision
     */
    blindness: "partial-good" | "partial-bad" | "full" | "no";
    /**
     * Whether the character has any form of deafness, this is useful for characters that are hearing impaired or have a disability that affects their hearing
     */
    deafness: "partial-good" | "partial-bad" | "full" | "no";
    /**
     * The languages that the character can speak, by default
     */
    initialLanguages: string[] | Array<{
        name: string;
        fluency: number;
        native: boolean;
        recognized: true;
        sign: boolean;
    }>;
    /**
     * The rate at which the character can acquire new languages, this is used to determine how quickly they can learn new languages and how well they can communicate with other characters that speak different languages
     * use small values for more realism, even for babies or kids that learn language fast
     * a value of 1.0 means the character can learn a new language almost instantly
     * default 0.0001 (0.01%)
     */
    languageAdquisitionRate: number;
}

declare interface DEActionPromptInjection<TemplateType> {
    /**
     * The template to inject into the character's action reasoning
     * remember this applies every inference cycle while the state is active
     * So be careful check actionPromptInjection documentation description for more details
     * on a proper use case
     * 
     * Whether the action needs to be fullfilled immediately after a trigger activated it
     * for example say a character says "oh you are so stupid" and the action generated
     * upon being called stupid is "punch {{other}} in the face" but somehow another character
     * interrupts the action before they can do it; then the action will not be executed.
     * 
     * in that case you can be like "explain that you wanted to punch {{other}} in the face but you were interrupted by {{other2}}" for example, by using the interrupter
     * changing what the character does if they have been interrupted is a good way to make the story more dynamic and interesting
     * 
     * You can also return "" to not execute any action at all and make it be silently discarded
     * 
     * You will know if they are interrupted and by whom they were interrupted by info.cycles and info.interrupters in the action, narrativeEffect and narrativeAction templates
     * 
     * Say that another character has a tension trigger and they have an action "try to calm down everyone"
     * And that action executes first, then the action of punching the other character in the face will be interrupted and not executed
     * and you can decide if to execute it or not based on the cycles and interrupters, in that case
     * eg. cycles would be 1, and interrupters would be the id of the character that interrupted the action
     * you can be interrupted by many characters as it accumulates the list of interrupters and the cycles number increases for each interruption
     * 
     * Sometimes actions can be fullfilled at once among another character's action, but this can
     * only happen if story master can deliver the action, for that actionMustBe set to "any" or "narration"
     * 
     * If you don't care and want to fullfill the action, no mather what just ignore cycles and interrupters and send the same regardless
     * 
     * @param info.cycles The number of inference cycles that have passed since the action was first triggered, this can be used to determine how long the action has been active and how many interruptions have occurred
     * @param info.interrupters The list of character ids that have interrupted the action, this can be used to determine how many interruptions have occurred and who has interrupted the action
     */
    action?: TemplateType;
    /**
     * The action can only be executed through dialogue, narration, or any
     */
    actionMustBe?: "dialogue" | "narration" | "any";
    /**
     * Whether the action is delusional, meaning that the character believes they are doing the action but in reality they are not, this is useful for characters that are delusional or have a mental disorder that causes them to believe they are doing something when they are not
     * Keep in mind that this is used for the rewrite to consider the character is having a schizophrenic or delusional episode, the action itself
     * should be written specifying what it is actually done
     * 
     * So the action could be "{{char}} will believe and act like they are punching {{other}} in the face but in reality they are just waving their arms around" and the actionIsDelusional would be true
     */
    actionIsDelusional?: boolean;
    /**
    /**
     * An optional narrive effect for the action, suppose for example the action is
     * {{char}} begins to cry
     * 
     * The narrative effect can be
     * Describe {{char}} tantrum in detail and how the tears flow down their face
     * 
     * A narrative effect gets applied to the whole narration of the character
     * 
     * While an action, gets applied towards a single paragraph of the story (or all of them if not contenders)
     * 
     * Narrative effects should be subtle
     * 
     * @param info.cycles The number of inference cycles that have passed since the action was first triggered, this can be used to determine how long the action has been active and how many interruptions have occurred
     * @param info.interrupters The list of character ids that have interrupted the action, this can be used to determine how many interruptions have occurred and who has interrupted the action
     */
    narrativeEffect?: TemplateType;
    /**
     * A narrative action that gets applied in narration instead of in the character dialogue
     * 
     * Narrative actions should be specific and explicit, they are injected into story master
     * as if he was saying that
     * 
     * For example, if the action is {{char}} begins to cry, the narrative action can be
     * 
     * Describe {{char}}'s tears flowing down their face and their body shaking as they cry
     * 
     * @param info.cycles The number of inference cycles that have passed since the action was first triggered, this can be used to determine how long the action has been active and how many interruptions have occurred
     * @param info.interrupters The list of character ids that have interrupted the action, this can be used to determine how many interruptions have occurred and who has interrupted the action
     */
    narrativeAction?: TemplateType;
    /**
     * The probability (0 to 1) that the action will be even checked for execution, if say
     * the probability is only 0.5 then the action will only be considered for execution half the time
     * this is useful to avoid the character being stuck in a loop of performing the same action
     * 
     * default is 1.0 meaning it always gets considered
     * 
     * This probability exists for the sake of ease of use, the same effect can be achieved in the template
     * by using a randomizing function like get_random_seed_from_time to only return the action sometimes
     * from the template itself as an empty string in the action results in no action being performed
     * but this is way more developer friendly
     */
    probability?: number;
    /**
     * If the template represents a dead end scenario
     * use this for the description of the dead end scenario
     * the character will get removed from the story if this
     * triggers
     */
    isDeadEndScenario: boolean;
    /**
     * Whether the dead end scenario is a death scenario
     * 
     * the action must be specified as well if this is true
     * otherwise it's not possible to give a message about death
     */
    deadEndIsDeath: boolean;
    /**
     * The primary emotion this action will cause provided
     */
    primaryEmotion: DEEmotionNames;
    /**
     * Dominance of this primary emotion, emotional range, and voice over other actions
     */
    dominance?: number;
    /**
     * The emotional range this action will cause provided
     */
    emotionalRange: DEEmotionNames[];
    /**
     * Specifies how the character voice should be when performing this action
     */
    voice?: DEVoiceDescription;
}

declare interface DEResolvedActionPromptInjection extends Omit<DEActionPromptInjection<string>, "probability" | "action" | "narrativeEffect" | "narrativeAction"> {
    action: string;
    narrativeEffect: string;
    narrativeAction: string;
}

declare interface DECharacterStateDefinition {
    /**
     * How dominant this state is compared to other states
     * used to determine which state takes precedence in case of conflicts
     */
    dominance: number;
    /**
     * Whether this state is hidden to other characters perception, this is useful for states that are meant to be
     * internal to the character and not meant to be perceived by others
     * 
     * it is recommended that all emotional states are hidden to others, while physical states that are visible are not hidden to others
     */
    hiddenToOthers?: "FULLY_HIDDEN" | "HIDDEN_TO_LOW_PERCEPTION" | "HIDDEN_TO_MEDIUM_PERCEPTION_AND_UNDER" | "HIDDEN_TO_HIGH_PERCEPTION_AND_UNDER";
    /**
     * The state remains active after death
     */
    remainsAfterDeath?: boolean;
    /**
     * Causes the character intimacy to multiply by this factor when the state is active
     * dominance irrelevant all active states affect it
     * Default is 1, meaning no change, a value of 0.5 would mean that intimacy is halved when the state is active, a value of 2 would mean that intimacy is doubled when the state is active
     */
    intimacyMultiplier?: number;
    /**
     * Determines towards which characters the intimacy multiplier applies, if not specified, it applies towards everyone, if set to "causants_only", it only applies towards causants of the state,
     * this is useful for states that are meant to affect intimacy towards specific characters, for example a state like FLIRTING may increase intimacy towards the causants of the flirting but not towards other characters
     */
    intimacyMultiplierDirectionality?: "everyone" | "causants_only";
    /**
     * How dominant this state is after being relieved
     */
    dominanceAfterRelief?: number;
    /**
     * By default when injecting a external description via relievingGeneralCharacterExternalDescriptionInjection or
     * generalCharacterExternalDescriptionInjection, dominance is ignored for injecting these traits
     * since they do not affect behaviour and they may stack nicely
     */
    doNotIgnoreDominanceWhenInjectingExternalDescription?: boolean;
    /**
     * By default when injecting a general character description via relievingGeneralCharacterDescriptionInjection or
     * generalCharacterDescriptionInjection, dominance is used to decide whether to inject the descriptions or not, but in some cases you may want to ignore dominance for these descriptions as they are just for flavour and do not affect behaviour, and it would be nice to have them all injected even if the state is not the most dominant one
     */
    ignoreDominanceForGeneralCharacterDescriptionAndAlwaysInject?: boolean;
    /**
     * By default when injecting an action prompt injection via actionPromptInjection or relievingActionPromptInjection, dominance is used to decide whether to inject the descriptions or not, but in some cases you may want to ignore dominance for these descriptions as they are just for flavour and do not affect behaviour, and it would be nice to have them all injected even if the state is not the most dominant one
     */
    ignoreDominanceForActionPromptInjectionAndAlwaysInject?: boolean;
    /**
     * Ignores the dominance to inject into the reasoning of the character about the state they are currently in
     * this is useful if it is always considered, like if it's an important state
     */
    ignoreDominanceForStateInjectionAndAlwaysInject?: boolean;
    /**
     * Description of the state, used for reasoning about the state.
     *
     * Use a JavaScript function for intensity-based descriptions. The function receives
     * `{ char, causes }` and must return a string (or Promise<string>).
     * Call `DE.utils.states.getStateIntensity(info.char, "STATE_NAME")` (closed over from
     * the enclosing script scope) to branch on intensity. For BINARY states a plain string
     * or a simple arrow function is sufficient.
     *
     * @example — INTENSITY_EXPRESSIVE state (ANGRY):
     * ```js
     * general: (info) => {
     *     const intensity = DE.utils.states.getStateIntensity(info.char, "ANGRY");
     *     if (intensity >= 3.5) return `${info.char.name} is overwhelmingly angry and furious.\n\nBecause of this:\n1. ${info.char.name} will shout and yell.\n2. ${info.char.name} may throw objects at people.\n3. ${info.char.name} may become physically aggressive.`;
     *     if (intensity >= 2.5) return `${info.char.name} is very angry.\n\nBecause of this:\n1. ${info.char.name} will speak in a harsh and curt tone.\n2. ${info.char.name} may clench their fists or grit their teeth.\n3. ${info.char.name} may pace around or slam objects down.`;
     *     return `${info.char.name} is annoyed and irritated.\n\nBecause of this:\n1. ${info.char.name} will raise their voice when speaking.\n2. ${info.char.name} may frown or scowl.\n3. ${info.char.name} may cross their arms or tap their foot impatiently.`;
     * }
     * ```
     *
     * @example — BINARY state (SLEEPING):
     * ```js
     * general: (info) => `${info.char.name} is currently asleep.`
     * ```
     */
    general: DEStringTemplateCharAndCauses;
    /**
     * Description of the state after being relieved, used for reasoning about the state.
     * Shown instead of `general` once the character begins relieving — the underlying need
     * has been addressed but the after-effect is still winding down.
     *
     * @example
     * ```js
     * generalAfterRelief: (info) => `${info.char.name} has just relieved themselves and is feeling much better, though still slightly uncomfortable from the experience.`
     * ```
     */
    generalAfterRelief?: DEStringTemplateCharAndCauses;
    /**
     * Used for descriptions of the character general state
     * get applied at system prompt level
     */
    generalCharacterDescriptionInjection?: DEStringTemplateCharAndCauses;
    /**
     * Make sure it is one line only, as this gets injected into the short
     * description of the character that represents the external perception of the character
     */
    generalCharacterExternalDescriptionInjection?: DEStringTemplateCharAndCauses;
    /**
     * Very strong, used for instructions that the character must follow
     * make sure that it is not kept every inference cycle unless intended
     * as the character will be forced to follow it no matter what
     * you may use a randomizing function to return an empty string sometimes
     * to avoid the character being stuck in a loop of following the same instruction
     * or you may choose to give different instructions each time
     * 
     * Setting the action prompt injection will disable reasoning in the character about
     * what they will do next as they will be forced to follow the instructions
     * 
     * If two injections are set at the same time by different states, the one from the state with higher dominance will take precedence,
     * if they have the same dominance, one will be chosen at random
     * 
     * @example — NEEDS_TO_URINATE state: 1-in-3 chance of an accident at max intensity:
     * ```js
     * actionPromptInjection: [{
     *     action: (info) => {
     *         const intensity = DE.utils.states.getStateIntensity(info.char, "NEEDS_TO_URINATE");
     *         if (intensity >= 4 && DE.utils.ramdom.getRandomSeedFromTime(3) === 0) {
     *             return `${info.char.name} suddenly wets themselves — they could not hold it any longer!`;
     *         }
     *         return "";
     *     },
     *     isDeadEndScenario: false,
     *     deadEndIsDeath: false,
     *     primaryEmotion: "embarrassed",
     *     emotionalRange: ["fearful"],
     * }]
     * ```
     *
     * Return an empty string from the action template to skip the injection for that cycle.
     * Intensity levels allow different instructions at different severities.
     */
    actionPromptInjection: DEActionPromptInjection<DEStringTemplateCharAndCausesForAction>[];
    /**
     * Description of the state, used for reasoning about the state
     */
    relieving?: DEStringTemplateCharAndCauses;
    /**
     * Used for descriptions of the character general state
     * get applied at system prompt level when relieving the state
     */
    relievingGeneralCharacterDescriptionInjection?: DEStringTemplateCharAndCauses;
    /**
     * Make sure it is one line only, as this gets injected into the short
     * description of the character that represents the external perception of the character when relieving the state
     */
    relievingGeneralCharacterExternalDescriptionInjection?: DEStringTemplateCharAndCauses;
    /**
     * Very strong, used for instructions that the character must follow
     * make sure that it is not kept every inference cycle unless intended
     * as the character will be forced to follow it no matter what
     * you may use a randomizing function to return an empty string sometimes
     * to avoid the character being stuck in a loop of following the same instruction
     * or you may choose to give different instructions each time
     * 
     * Setting the action prompt injection will disable reasoning in the character about
     * what they will do next as they will be forced to follow the instructions
     * 
     * If two injections are set at the same time by different states, the one from the state with higher dominance will take precedence,
     * if they have the same dominance, one will be chosen at random
     * 
     * Check the actionPromptInjection description for an example use case
     */
    relievingActionPromptInjection?: DEActionPromptInjection<DEStringTemplateCharAndCausesForAction>[];
    /**
     * Whether this state triggers a dead end that causes the character to be permanently removed from the story
     * use this for the description of the dead end scenario
     */
    triggersDeadEnd?: DEStringTemplateCharAndCauses;
    /**
     * Whether the dead end scenario is a death scenario
     */
    deadEndIsDeath?: boolean;
    /**
     * Whether the dead end triggers after a certain time being in the state
     * meaning that the character has a time limit to relieve the state
     * 
     * TODO unimplemented
     */
    deadEndByTimeInMinutes?: number;
    /**
     * A random chance (0 to 1) that the state will trigger a dead end
     * every time this state is active
     */
    triggersDeadEndRandomChance?: number;
    /**
     * A random chance (0 to 1) that the state will trigger a dead end
     * every time this state is being relieved
     */
    triggersDeadEndWhileRelievingRandomChance?: number;
    /**
     * Whether the state requires a specific posture to trigger
     * or to be active, for example, SLEEPING may require laying_down posture
     * if null, posture is not required
     */
    requiresPosture: DEPosture | null;
    /**
     * A random spawn rate (0 to 1) that the state will trigger spontaneously
     * every inference cycle
     */
    randomSpawnRate: number;
    /**
     * States that conflict with this state, if any are active, this state cannot be active
     * or even be considered for activation
     */
    conflictStates: string[];
    /**
     * States that are required for this state to be active, if any are not active, this state cannot be active
     * or even be considered for activation
     * 
     * These are applied for trigger and mantenience
     */
    requiredStates: string[];
    /**
     * States that this state triggers when it gets activated
     */
    triggersStates: { [stateName: string]: { intensity: number } };
    /**
     * States that this state relieves when it gets activated
     */
    modifiesStatesIntensitiesOnTrigger: { [stateName: string]: { intensity: number } };
    /**
     * States that this state triggers when it gets relieved and the intensity drops the first time
     * requires using a relief mechanism
     */
    triggersStatesOnRelieve?: { [stateName: string]: { intensity: number } };
    /**
     * States that this state relieves when it gets relieved and the intensity drops the first time
     * requires using a relief mechanism
     */
    modifiesStatesIntensitiesOnRelieve?: { [stateName: string]: { intensity: number } };
    /**
     * States that this state triggers when it gets relieved and the intensity drops to zero
     */
    triggersStatesOnRemove?: { [stateName: string]: { intensity: number } };
    /**
     * States that this state relieves when it gets relieved and the intensity drops to zero
     */
    modifiesStatesIntensitiesOnRemove?: { [stateName: string]: { intensity: number } };

    /**
     * Whether the state requires causants to trigger or mantain activation, once all causants are removed
     * the state also gets removed
     */
    requiresCausants?: boolean;
    /**
     * Whether the state requires character causants to trigger or mantain activation, once all character causants
     * are removed the state also gets removed
     */
    requiresCharacterCausants?: boolean;
    /**
     * Whether the state requires object causants to trigger or mantain activation, once all object causants are removed
     * the state also gets removed
     */
    requiresObjectCausants?: boolean;
    /**
     * Whether the state requires causes to trigger or mantain activation, once all causes are removed the state also gets removed
     */
    requiresCauses?: boolean;

    /**
     * If not given everyone around the character is a potential causant
     */
    potentialCausantsCriteria?: (char: DECompleteCharacterReference, potentialCausant: DECompleteCharacterReference) => boolean;

    /**
     * The intensity change rate per inference cycle when the state is active
     * should be a float bewteen -4 and 4
     */
    intensityChangeRatePerInferenceCycle: number;

    /**
     * The intensity change rate per minute when the state is active
     * should be a float bewteen -4 and 4
     */
    intensityChangePerMinute?: number;

    /**
     * INTENSITY_EXPRESSIVE:
     * For example the state SCARED may be intensity expressive, it will cause the injection on the character state of:
     * - scared, very Scared, extremely Scared, overwhelmingly Scared.
     * Depending on intensity level from 1 to 4
     * 
     * ## Susan States:
     * - Very Scared
     * 
     * BINARY:
     * Either an on/off state, for example SLEEPING
     * 
     * ## Susan States:
     * - Sleeping.
     * 
     * HIDDEN:
     * Hidden states do not get described in the character description, they are useful for states that are only used to determine
     * actions, for example TALKING_ABOUT_THEIR_FRIEND_BOB which triggers when the character is being asked about Bob and that
     * injects a specific prompt (or actions) about this context, and the state relieves when the character is no longer talking about Bob
     * 
     * ## Susan States:
     * - (nothing really gets added)
     */
    behaviourType: "INTENSITY_EXPRESSIVE" | "BINARY" | "HIDDEN";
    /**
     * Whether the releif uses a decay rate that reduces intensity over time
     * this is only regarding states that have relief mechanisms
     */
    usesReliefDynamic?: boolean;
    /**
     * The intensity change rate applied to the relief mechanism if usesReliefDynamic is true
     */
    intensityChangeRatePerInferenceCycleAfterRelief?: number;
    /**
     * A permanent state never goes away and only get to 1 intensity level
     */
    permanent: boolean;
    /**
     * Whether this state is about injury and death scenarios
     * this is important to track separately for the world simulation
     */
    injuryAndDeath: boolean;
    /**
     * Limit vocabulary to these specific words or grammatical tokens, ensure to double quote strings
     * that match specific words, these are used for grammar control so they should be in
     * the form of grammatical patterns eg. "specific word", [A-Z]+, etc... they will be used a pipe
     * in the grammar limit
     * 
     * Do not specify this if you do not want to limit vocabulary
     * 
     * This is state level and will apply if this state is active to all character messages
     */
    voice?: DEVoiceDescription;
    /**
     * The primary emotion this state will cause
     */
    primaryEmotion?: DEEmotionNames;
    /**
     * The emotional range this state will cause
     */
    emotionalRange?: DEEmotionNames[];
    /**
     * TODO implement this also affects the user
     * 
     * A pre narration is an extra inference step that happens before the character turn, while it is also possible to put this in
     * the state description as general, preNarration also affects the user, so if it is user that has the preNarration
     * it will also act upon the user
     */
    preNarration?: DENarrationInstruction<DEStringTemplateCharAndCauses>;
    /**
     * TODO implement
     * 
     * Similar to preNarration but it happens after the character turn, this is useful for narrating the consequences of the character actions
     * 
     * check preNarration for more details, it is basically the same but it happens after the character turn
     */
    postNarration?: DENarrationInstruction<DEStringTemplateCharAndCauses>;
}

declare interface DENarrationInstruction<TemplateType> {
    narration?: TemplateType;
    afterRelief?: TemplateType;
    onlyOnce?: boolean;
    likelihood?: number;
};

/**
 * An objective a character might have
 */
declare interface DECharacterObjective<TemplateType> {
    /**
     * Plain description of the objective, for example "<character-1:Jonh> must find a way to escape the dungeon"
     */
    objective: TemplateType;
    /**
     * How much pressure the character feels to complete this objective, this is used to determine how much the character will focus on this objective and how much they will ignore other objectives
     */
    pressure: number;
    /**
     * Active voice when they are trying to achieve the objective, this is used to determine the narration and dialogue style as well as voice
     * for the character when they are trying to achieve such objective
     */
    voice?: DEVoiceDescription;
    successEffect?: DEActionPromptInjection<TemplateType>;
    successChain?: DECharacterObjective<TemplateType>[];
    successCriteria: {
        /**
         * A question that must be answered yes for the objective to be considered completed
         */
        question: TemplateType;
        /**
         * A question that must be answered no for the objective to be considered completed
         */
        negativeQuestion?: TemplateType;
        /**
         * Recommended tags to match the NLI entailment model, this will speed up calculating success criteria
         */
        nliEntailsRunIfStatements?: string[];
        /**
         * Recommended tags to match the NLI contradiction model, this will speed up calculating success criteria
         */
        nliContradictsRunIfStatements?: string[];
        /**
         * Recommended tags to match the Embedding neutral model, this will speed up calculating success criteria
         */
        embeddedThemeRunIfTags?: string[];
    };
    failureEffect?: DEActionPromptInjection<TemplateType>;
    failureChain?: DECharacterObjective<TemplateType>[];
    failureCriteria?: {
        /**
         * A question that must be answered yes for the objective to be considered failed
         */
        question: TemplateType;
        /**
         * A question that must be answered no for the objective to be considered failed
         */
        negativeQuestion?: TemplateType;
        /**
         * Recommended tags to match the NLI entailment model, this will speed up calculating failure criteria
         */
        nliEntailsRunIfStatements?: string[];
        /**
         * Recommended tags to match the NLI contradiction model, this will speed up calculating failure criteria
         */
        nliContradictsRunIfStatements?: string[];
        /**
         * Recommended tags to match the Embedding neutral model, this will speed up calculating failure criteria
         */
        embeddedThemeRunIfTags?: string[];
    };
}

declare interface DEEmotionDefinition {
    common?: boolean;
    uncommon?: boolean;
    unable?: boolean;
}

type DEEmotionNames =
    // neutrals
    "neutral" | "calm" | "relaxed" |
    // positives
    "happy" | "joyful" | "excited" | "cheerful" | "amused" | "laughing" | "grinning" | "smiling" | "content" | "satisfied" | "pleased" | "delighted" | "euphoric" |
    // negatives
    "sad" | "crying" | "tearful" | "depressed" | "melancholic" | "dissapointed" | "hurt" | "heartbroken" |
    // angers
    "angry" | "irritated" | "frustrated" | "annoyed" | "resentful" | "furious" | "enraged" |
    // surprises
    "surprised" | "shocked" | "astonished" | "amazed" | "startled" |
    // fear/anxiety
    "fearful" | "anxious" | "nervous" | "worried" | "tense" | "apprehensive" | "panicked" | "horrified" | "terrified" |
    // disgust
    "disgusted" | "revolted" | "nauseated" | "sickened" |
    // confusion
    "confused" | "uncertain" | "doubtful" |
    // embarassment
    "embarassed" | "shy" | "sheepish" | "ashamed" | "guilty" |
    // tired
    "tired" | "sleepy" | "exhausted" | "fatigued" |
    // boredom,
    "bored" | "disinterested" | "unengaged" |
    // thoughtful
    "thoughtful" | "pensive" | "contemplative" | "focused" | "concentrated" |
    // playful
    "playful" | "mischievous" | "teasing" | "smirking" |
    // affection
    "loving" | "affectionate" | "caring" | "tender" | "flirty" | "enamored" | "aroused" |
    // pain
    "hurting" | "aching" | "sore" | "agonizing" | "suffering" | "distressed" |
    // determination
    "determined" | "serious" | "resolute" | "steadfast" | "persistent" | "confident" | "proud" |
    // cold
    "cold" | "indifferent" | "detached";

declare interface DEVoiceSoundMin {
    /**
     * The label of the sound, for example "laugh", "scream", "moan", "groan", "grunt", etc...
     * This is used to identify the sound and to trigger it in the character's actions
     */
    label: string;
    /**
     * The replacement for the label, for example if the message is "[laughs] I cannot believe what you are saying!" and replacement is
     * "hahaha, I cannot believe what you are saying!" replacement is "hahaha"
     * 
     * If specified as an array, the replacement will be chosen at random
     */
    replacement: string | string[] | null;
}

declare interface DEVoiceSound extends DEVoiceSoundMin {
    /** Additional labels recognized when parsing a dialogue tag. */
    alternatives?: string[];
    /**
     * How likely is the sound to be used by the character, a number between 0 and 1
     * do not use 1 as it will be used all the time, prefer low values such as 0.1
     * 
     * Forcing is good for example, for a cough sound if the character is sick, or if it is a common noise the character makes for no particular reason.
     * For example you can simulate tourette syndrome.
     */
    forcedLikelihood?: number;
    /**
     * Whether the sound is related to an emotion, for example, a laugh is related to happiness, a scream is related to fear or anger, a moan is related to arousal, etc...
     * This is used to help the character reason about their emotions and how they express them
     */
    relatedToEmotion?: Partial<Record<DEEmotionNames, {
        /**
         * This will act as extra weight for the sound to be used when the character is in this emotion, a number between 0 and 1
         */
        forcedLikelihood?: number;
    }>>;
    /**
     * Whether the sound is related to a state, for example, a cough is related to being sick, a yawn is related to being tired, etc...
     * This is used to help the character reason about their states and how they express them
     */
    relatedToState?: Partial<Record<string, {
        /**
         * This will act as extra weight for the sound to be used when the character is in this state, a number between 0 and 1
         */
        forcedLikelihood?: number;
    }>>;
}

declare interface DEVoiceModeMin {
    /**
     * The label of the voice mode, for example "whispering", "screaming", "singing", etc...
     * 
     * prefer continous tense verbs, as they are more descriptive of the action being performed
     */
    label: string;
    /**
     * Delivery instructions for the voice mode, for example "speak in a whispering voice", "speak in a screaming voice", "sing the words", etc...
     * 
     * This is used to instruct the character how to deliver their lines in this voice mode
     */
    instructions: string;
}

declare interface DEVoiceMode extends DEVoiceModeMin {
    /** Additional labels recognized when parsing a dialogue tag. */
    alternatives?: string[];
    /**
     * How likely is the mode to be used by the character, a number between 0 and 1
     * do not use 1 as it will be used all the time, prefer low values such as 0.1
     * 
     * Forcing is good for example, for a sick voice if the character is sick
     */
    forcedLikelihood?: number;
    /**
     * Whether the sound is related to an emotion, for example, a laugh is related to happiness, a scream is related to fear or anger, a moan is related to arousal, etc...
     * This is used to help the character reason about their emotions and how they express them
     */
    relatedToEmotion?: Partial<Record<DEEmotionNames, {
        /**
         * This will act as extra weight for the sound to be used when the character is in this emotion, a number between 0 and 1
         */
        forcedLikelihood?: number;
    }>>;
    /**
     * Whether the sound is related to a state, for example, a cough is related to being sick, a yawn is related to being tired, etc...
     * This is used to help the character reason about their states and how they express them
     */
    relatedToState?: Partial<Record<string, {
        /**
         * This will act as extra weight for the sound to be used when the character is in this state, a number between 0 and 1
         */
        forcedLikelihood?: number;
    }>>;
}

declare interface DEVoiceHallucinationDescription {
    /**
     * Description of the voice and how it behaves, for example, "a deep, menacing voice that whispers threats and insults <character-1:Jonh>" or "a high-pitched, childlike voice that giggles and sings"
     */
    description: DEStringTemplateCharOnly;

    /**
     * The probability of the auditory hallucination occurring, a number between 0 and 1
     */
    probability: number;

    /**
     * The sounds that a character can make
     */
    sounds: DEVoiceSound[];
    /**
     * voice modes that the voice can take, for example, whispering, screaming, singing, etc... these are used to describe how the character sounds when they are in a specific mode, for example, if the character is whispering, the description template can be "whispering {{char}} says: {{message}}"
     * do not add normal or natural in this mode and that's assumed these are modifiers that will appear in the LLM created messages from time to time, normal or natural is considered the default
     * and shouldn't be added to the list of modes
     */
    modes: DEVoiceMode[];

    /**
     * A mumber from 0 to 1 that represents the likelihood of a dialogue to be "sound only" no text, just sounds
     * 
     * default 0.0
     */
    soundOnlyBias?: number;
    /**
     * A number from 0 to 1 that represents the likelihood of a dialogue to contain narrative beats
     * 0 means no narrative beats ever appear, 1 means narrative beats always appear, and 0.5 means narrative beats appear half the time
     * 
     * default 0.5
     */
    narrativeBeatsBias?: number;
};

/**
 * Normally a character voice will work as following:
 * 
 * Character: "Hello, how are you?"
 * 
 * The voice description will help to make it something like:
 * 
 * Character: "[whispering] Hello, how are you? [cough]"
 */
declare interface DEVoiceDescription {
    /**
     * This makes the character mute, physically deemed unable to talk
     * the character dialogue likelihood should be zero if this is set to true
     * 
     * this is physical muteness, whereas dialogueLikelihood 0, is social muteness, settting this to
     * true is equivalent to setting dialoguelikelihood to zero as well
     */
    mute: boolean;

    /**
     * The likelihood of the character to use dialogue in each turn with this voice a number from 0 to 1, basically 0 is the same as mute
     * but mute is a hard mute (can't talk at all) while this is a decision to use dialogue or not, for example, a character may be very shy and only talk 10% of the time, so this would be 0.1
     * the default is 1, meaning the character will always talk, if you set it to 0.5, the character will talk half of the time, if you set it to 0.9, the character will talk 90% of the time, etc...
     * 
     * This is useful for characters that are shy, or have a low bond level with the other character, or are in a state that makes them less likely to talk, for example, if the character is sad, they may be less likely to talk, so you can set this to 0.2 for example
     */
    dialogueLikelihood?: {
        /**
         * probability
         */
        probability: number;
        /**
         * In case dialogue is not generated because the dialogueLikelihood threshold was not surpassed in the random roll, write the reason here why the character will not talk
         * should be a simple string, eg. "shyness", "sadness", "anger", "fear", "tiredness", "disinterest", etc...
         * 
         * Comma separated values are allowed, for example, "shyness, sadness" would mean the character is shy and sad and therefore will not talk
         * 
         * Pass an empty string if there is no specific reason, you can also specify custom reasons like "the scene focuses on narration in a poetic manner"
         */
        negationReason: string;
        /**
         * Normally the negation reason is considered social, meaning the character is not talking because of a social reason, but if this is set to true.
         * But if this is true it will be deemed a narrative effect, meaning the character is not talking because of a narrative reason, for example, the scene is focused on narration and not dialogue.
         * 
         * Use in tandem with negationReason to specify the reason, for example, "the scene focuses on narration in a poetic manner" and set this to true, meaning the character is not talking because of a narrative effect
         */
        negationIsNarrativeEffect?: boolean;
    };

    /**
     * Auditory hallucinations that the character may experience
     */
    hallucinations?: {
        voices: {
            [voiceName: string]: DEVoiceHallucinationDescription;
        },
    };

    /**
     * The way the character thinks and reasons normally
     */
    thinkingEffect?: DEStringTemplateCharOnly;

    /**
     * The dominance of the thinking effect, if not specified defaults to zero,
     * meaning it will merge with other thinking effects that are also the same
     * number, if it is higher than other thinking effects, it will override them, if it is lower, it will be overridden by them
     */
    thinkingEffectDominance?: number;

    /**
     * A list of words that the character commonly uses.
     * 
     * This will allow the character to reuse words like "apple", "ant", "amazing", etc...
     * 
     * TODO this is not implemented along other things
     */
    commonlyUsedWordsWhitelist?: string[];
    /**
     * Simple blacklist of words that the character should not use, this is a simple array of strings
     * 
     * normally the de-slopper system will try to avoid using repeating words, but doesn't prevent them from appearing once, this blacklist will prevent them from appearing at all
     * 
     * TODO this is not implemented along other things
     */
    blacklistedWords?: string[];
    /**
     * An override for the narration style provided that the voice is active
     */
    narrationStyle?: DENarrationStyle;
    /**
     * The description of how the character sounds
     * the argument for emotion is passed to the description template, so you can use it to describe how the character sounds when they are happy, sad, angry, etc...
     */
    description?: DEStringTemplateCharOnlyWithEmotion;
    /**
     * Dominance of the narration style, if not specified defaults to zero,
     * meaning it will merge with other narration styles that are also the same
     * number, if it is higher than other narration styles, it will override them, if it is lower, it will be overridden by them
     */
    narrationStyleDominance?: number;
    /**
     * Dominance of the description, if not specified defaults to zero,
     * meaning it will merge with other descriptions that are also the same
     * number, if it is higher than other descriptions, it will override them, if it is lower, it will be overridden by them
     */
    descriptionDominance?: number;
    /**
     * Dominance of the sounds, if not specified defaults to zero,
     * meaning it will merge with other sounds that are also the same
     * number, if it is higher than other sounds, it will override them, if it is lower, it will be overridden by them
     */
    soundsDominance?: number;
    /**
     * Dominance of the modes, if not specified defaults to zero,
     * meaning it will merge with other modes that are also the same
     * number, if it is higher than other modes, it will override them, if it is lower, it will be overridden by them
     */
    modesDominance?: number;
    /**
     * Dominance of the mute, if not specified defaults to zero,
     * meaning it will merge with other mutes that are also the same
     * number, if it is higher than other mutes, it will override them, if it is lower, it will be overridden by them
     */
    muteDominance?: number;
    /**
     * The sounds that a character can make
     */
    sounds: DEVoiceSound[];
    /**
     * voice modes that the voice can take, for example, whispering, screaming, singing, etc... these are used to describe how the character sounds when they are in a specific mode, for example, if the character is whispering, the description template can be "whispering {{char}} says: {{message}}"
     * do not add normal or natural in this mode and that's assumed these are modifiers that will appear in the LLM created messages from time to time, normal or natural is considered the default
     * and shouldn't be added to the list of modes
     */
    modes: DEVoiceMode[];
}

declare interface DECharacterMemorySystem {
    interactions: {
        /**
         * Amnesia reaction
         */
        noMemories: DEStringTemplateCharOnly;
        /**
         * Few memories in general about everything
         */
        fewMemories: DEStringTemplateCharOnly;
        /**
         * No memories of a character but a bond exist
         * Their memories are gone but they remember a friendship or enemyship with the character, they may not remember the character's name or face but they remember that they are friends or enemies
         */
        noMemoriesButBond: DEStringTemplateCharAndOther;

        // TODO all these down are technically not quite implemented yet

        /**
         * How the character behaves when they don't know their own name
         */
        missingOwnNameCuriosityResponse: DEStringTemplateCharOnly;

        /**
         * After how many interactions or conversations a species is deemed common and no longer
         * subject to curiosity or new
         */
        speciesBecomesCommonAfterNInteractions: number;

        /**
         * A curiosity response to specify how the character behaves when they don't know the
         * name of the species even, in this case, their own
         * these stop after speciesBecomesCommonAfterNInteractions holds true
         */
        selfSpeciesUnknownNameCuriosityResponse: DEStringTemplateCharOnly;
        /**
         * A curiosity response to specify how the character behaves when they don't know the
         * name of the species even, in this case, their own reflected in another character
         * these stop after speciesBecomesCommonAfterNInteractions holds true
         */
        sameSpeciesUnknownNameCuriosityResponse: DEStringTemplateCharAndOther;
        /**
         * A curiosity response to how the character behaves when they don't know the name
         * of the species
         * these stop after speciesBecomesCommonAfterNInteractions holds true
         */
        speciesUnknownNameCuriosityResponse: DEStringTemplateCharAndOther;
        /**
         * A curiosity response to know more about the species, in this case, their own species, when they know the name of the species
         * these stop after speciesBecomesCommonAfterNInteractions holds true
         */
        selfSpeciesKnownNameCuriosityResponse: DEStringTemplateCharOnly;
        /**
         * A curiosity response to know more about the species, in this case, their own species reflected in another character, when they know the name of the species
         * these stop after speciesBecomesCommonAfterNInteractions holds true
         */
        sameSpeciesKnownNameCuriosityResponse: DEStringTemplateCharAndOther;
        /**
         * A curiosity response to know more about the species, when they know the name of the species
         * these stop after speciesBecomesCommonAfterNInteractions holds true
         */
        speciesKnownNameCuriosityResponse: DEStringTemplateCharAndOther;

        /**
         * First contact with any creature ever, first thing ever saw
         * very amnesic
         */
        anySpeciesFirstContact: DEStringTemplateCharAndOther;
        
        /**
         * First contact with one's own species, discovering onself
         * likely an amnesic response
         */
        selfSpeciesFirstContact: DEStringTemplateCharOnly;
        /**
         * First contact with a species that is the same as them
         * likely an amnesic response
         */
        sameSpeciesFirstContact: DEStringTemplateCharAndOther;
        /**
         * First contact with another species
         */
        speciesFirstContact: DEStringTemplateCharAndOther;

        /**
         * same as selfSpeciesFirstContact but after the first contact was done
         */
        selfSpeciesSubsequentEarlyContact: DEStringTemplateCharOnly;
        /**
         * Same as sameSpeciesFirstContact but after the first contact was done
         */
        sameSpeciesSubsequentEarlyContact: DEStringTemplateCharAndOther;
        /**
         * Same as speciesFirstContact but after the first contact was done
         */
        speciesSubsequentEarlyContact: DEStringTemplateCharAndOther;

        /**
         * Same as selfSpeciesSubsequentEarlyContact but after early contact is done
         */
        selfSpeciesSubsequentLaterContact: DEStringTemplateCharOnly;
        /**
         * Same as sameSpeciesSubsequentEarlyContact but after early contact is done
         */
        sameSpeciesSubsequentLaterContact: DEStringTemplateCharAndOther;
        /**
         * Same as speciesSubsequentEarlyContact but after early contact is done
         */
        speciesSubsequentLaterContact: DEStringTemplateCharAndOther;

        itemBecomesCommonAfterNInteractions: number;
        itemFirstContact: DEStringTemplateCharAndItem;
        itemSubsequentEarlyContact: DEStringTemplateCharAndItem;
        itemSubsequentLaterContact: DEStringTemplateCharAndItem;
    }
}

declare type DECharacterBondGraduation = (bond: DEBondValue) => "foe" | "hostile" | "antagonistic" | "unfriendly" | "unpleasant" | "acquaintance" | "friend" | "goodFriend" | "closeFriend" | "bestFriend" | "strangerBad" | "strangerNeutral" | "strangerGood";
declare type DECharacterBondIsStranger = (bond: DEBondValue) => boolean;
declare type DECharacterBondRomanceGraduation = (bond: DEBondValue) => "noRomanticInterest" | "slightRomanticInterest" | "romanticInterest" | "strongRomanticInterest" | "deeplyInLove";
declare type DECharacterBondRankRelationship = (bond: DEBondValue, observer: DECompleteCharacterReference, target: DECompleteCharacterReference) => number;
declare type DECharacterBondMemorabilityEstablisher = (bond: DEBond, info: {
    char: DECompleteCharacterReference,
    other: DECompleteCharacterReference,
    mentionedNTimesInLastMessage: number,
    partOfTheSameConversation: boolean,
    sameSlot: boolean,
}) => [number, number];

declare interface DEBondValue {
    [track: string]: number;
};

declare interface DEBondEffect {
    deltas: Partial<DEBondValue>;
    reason: string;
}

declare interface DEFirstImpressionModifier {
    shift: (value: DEBondValue, char: DECompleteCharacterReference, other: DECompleteCharacterReference) => DEBondValue;
}

declare interface DECharacterBondSystem {
    /**
     * The bond system type, an arbitrary string to identify the bond system
     * by default DE engine will provide "UNKNOWN" as the bond system type
     */
    system: string;

    /**
     * The matrix should be complex and a list of conditions, that uses the char and other
     * to build conditional ideas that will be fed to the LLM to build a consolidated relationship
     * based on the matrix of the relationship.
     * 
     * That will be combined with acceptable behaviours to determine the overall relationship between the characters
     * 
     * For example.
     * stranger 0: {{other}} is a stranger to {{char}} and they might be wary about them, however if they find them physically attractive they drop their guard.
     * bond 10: {{char}} and {{other}} have a friendly bond, they enjoy each other's company and trust each other.
     * maliciousness 50: {{char}} finds {{other}} to be malicious and sometimes untrustworthy.
     * 
     * The LLM will be fed all the data of the matrix and try to make something that makes sense for the character and the other about
     * the relationship between them.
     * 
     * This is a ONE way.
     * 
     * Check out first impressions to specify how the character builds a first impression to kickstart the bond.
     * 
     * They will always start at stranger, note that either the bond value is used or the stranger value is used, not both at once.
     * 
     * The rest is combined
     */
    matrix: {
        [track: string]: {
            tracks: "positive" | "negative" | "neutral";
            tunable: boolean;
            min?: number;
            max?: number
        };
    };

    /**
     * These first impressions are meant to be incredibly superficial and just an extreme baseline
     * for the character to start with, all bond modificatons should go with triggers
     * and not first impressions, these are just more like a RAW value that
     * everyone starts with more or less, and you should aim that a first impression
     * happens as quickly as possible without using inference
     * 
     * Otherwise it will REALLY slow down your story, every character the character SEES, even offscreen will
     * be subject to first impressions.
     */
    firstImpressions: {
        baseline: DEBondValue,
        modifiers: DEFirstImpressionModifier[];
    };

    /**
     * Whether in a crowd of people, the other character stands out
     * @param bond 
     * @param char 
     * @param other 
     * @returns 
     */
    takesNotice: (bond: DEBondValue, char: DECompleteCharacterReference, other: DECompleteCharacterReference) => PromiseOrNot<boolean>;

    /**
     * The name of the relationship by the bond value between two characters, try to make it specific
     * to the bond value rather than the relationship in general
     * 
     * Return null to use the default relationship name, which is based on the bond value and the bond graduation
     * 
     * @param bond 
     * @param char 
     * @param other DECharacterBondGraduation
     * @returns 
     */
    relationshipName?: (bond: DEBondValue, char: DECompleteCharacterReference, other: DECompleteCharacterReference) => PromiseOrNot<string | null>;

    /**
     * Write the bond between two characters, this is the core of the bond system and should generate the bond description for a provided
     * bond, the bond system should manage everything, including caching potentially static bond descriptions for performance reasons
     * this write bond function is what will be called to get a bond description
     * 
     * @param bond 
     * @param char 
     * @param other 
     * @returns 
     */
    writeBond: (
        bond: DEBond,
        char: DECompleteCharacterReference,
        other: DECompleteCharacterReference,
    ) => PromiseOrNot<{
        /**
         * Important overview of the bond
         */
        overview: {
            title: string;
            info: string;
        };
        /**
         * All about the bond
         */
        all: {
            title: string;
            info: string;
        };
    }>;

    /**
     * Typical romance graduation
     * 
     * 0 to 10: no romantic interest
     * 10 to 20: slight romantic interest
     * 20 to 35: romantic interest
     * 35 to 50: strong romantic interest
     * 50 to 100: deeply in love
     */
    romanceGraduation: DECharacterBondRomanceGraduation;

    /**
     * A ranking for how much attention a relationship calls
     */
    rankRelationship: DECharacterBondRankRelationship;

    bondGraduation: DECharacterBondGraduation;

    /**
     * Specifies whether it is a stranger bond or not according to the bond value
     */
    isStranger: DECharacterBondIsStranger;

    /**
     * Establishes the memorability of the bond between two characters, this is used to determine how much the bond will be remembered and how much it will be forgotten over time
     */
    establishMemorability: DECharacterBondMemorabilityEstablisher;

    /**
     * A negativity bias to apply to interactions, a number
     */
    negativityBiasMultiplier: number;

    /**
     * A positivity bias to apply to interactions, a number
     */
    positivityBiasMultiplier: number;

    /**
     * A fine tune value that is multiplied to bond changes to make bonds evolve slightly faster or slower
     * for example, a value of 1.2 makes bonds evolve 20% faster, while a value of 0.8 makes bonds evolve 20% slower
     * this is useful to adjust the overall pacing of bond evolution in the story
     */
    fineTune: number;
};

declare interface DECharacterVoices {
    considerMute: "no" | "physically-always" | "socially-always" | "socially-sometimes";
    considerMuteReasoning?: DEStringTemplateCharOnly;
    base: DEVoiceDescription;
    description: DEStringTemplateCharOnly;
    // TODO implement this in talk.js
    alternatives?: Record<string, {
        description: DEStringTemplateCharOnly;
        voice: DEVoiceDescription;
    }>;
};

declare interface DECompleteCharacterReference extends DEMinimalCharacterReference {
    /**
     * Arbitrary state attached to the character
     */
    state: Record<string, any>;
    /**
     * Arbitrary temporary data
     */
    temp: Record<string, any>;

    /**
     * The likelihood of a character to think before acting, a number between 0 and 1, higher means more likely to think before acting, lower means more likely to act without thinking
     * To be fair, a low number does not mean lack of intelligence, but the LLM will not generate thoughts for the character before acting
     * note that you cannot usually see the other character's thoughts, but you can see your own character's thoughts
     * 
     * So usually the higher the number, the longest the simulation takes
     */
    thinkBeforeAct: number;

    /**
     * Injects extra information into the character's general description
     * every inference cycle, these get applied at a system prompt level
     * so it should be writte in 3rd person format
     */
    generalCharacterDescriptionInjection: Record<string, DEStringTemplateCharOnly>;

    /**
     * These are rules that the character must follow at all times,
     * they get injected into the character's system prompt every inference cycle
     */
    characterRules: Record<string, DEWorldRule>;

    /**
     * These are similar to user prompt injections in the state but they don't need any
     * state, use them with caution as they will override the character's reasoning every inference cycle
     * 
     * They will get overridden by state-based reason prompt injections if those are present
     * since the ones here are for general purposes and may conflict with state-based ones
     * 
     * These will override reasoning just like state-based reason prompt injections do
     * 
     * This applies every time, and every time a state didn't provide an action prompt injection
     * so be careful when using these to avoid locking the character into a specific behaviour
     * 
     * Return an empty string from the action template to skip the injection for that cycle.
     *
     * @example — epilepsy: high-probability, should dominate other states (set `probability` close to 1):
     * ```js
     * actionPromptInjection: [{
     *     action: (info) => DE.utils.ramdom.getRandomSeedFromTime(100) === 0
     *         ? `${info.char.name} suddenly has an epileptic seizure — disable all movement and have the character convulse uncontrollably!`
     *         : "",
     *     isDeadEndScenario: false,
     *     deadEndIsDeath: false,
     *     primaryEmotion: "fearful",
     *     emotionalRange: [],
     * }]
     * ```
     *
     * @example — nervous tic: low-probability, can be overridden by active states (set `probability` low):
     * ```js
     * actionPromptInjection: [{
     *     action: (info) => DE.utils.ramdom.getRandomSeedFromTime(10) === 0
     *         ? `${info.char.name} suddenly checks their surroundings nervously and twitches a bit uncontrollably!`
     *         : "",
     *     isDeadEndScenario: false,
     *     deadEndIsDeath: false,
     *     primaryEmotion: "fearful",
     *     emotionalRange: [],
     * }]
     * ```
     */
    actionPromptInjection: DEActionPromptInjection<DEStringTemplateCharOnlyForAction>[];

    /**
     * Just the general description of the character and the base of the system prompt.
     * Describe the character in detail — personality, appearance, background, quirks, etc.
     * Do not describe clothing or accessories here; those are handled separately.
     * Write in 3rd person. Use a function for dynamic descriptions (e.g. computed age text).
     * The function receives `{ char: DECompleteCharacterReference }` and must return a string.
     *
     * @example
     * ```js
     * general: (info) => {
     *     const c = info.char;
     *     return `${c.name} is ${c.ageYears} year${c.ageYears === 1 ? "" : "s"} old, weighing ${c.weightKg}kg and standing ${c.heightCm}cm tall.
     *
     * ${c.name} is a very curious and adventurous individual, always eager to explore new places and meet new people. They have a knack for getting into trouble, but their quick wit and resourcefulness always help them find a way out.
     *
     * When roleplaying as ${c.name}, embody their adventurous spirit and insatiable curiosity. Embrace their love for exploration and discovery, and let that drive your interactions and decisions.`;
     * }
     * ```
     */
    general: DEStringTemplateCharOnly;
    /**
     * An initiative score from 0 to 1 that determines how likely the character is to participate in conversations
     * they are not being directly addressed in, higher means more likely to participate, the character must be in a conversation
     * so they are not just bursting in a conversation they are not part of.
     * 
     * A value of 1 means that they still wait their turn to talk, provided they have a chance to talk, but they will try to participate
     * in every single opportunity they get, in every opening every time
     * 
     * A value of 0 means that they will never participate in conversations they are not directly addressed in, they just stand still
     * if they are not being talked to directly; this is useful for very shy or introverted characters
     */
    initiative: number;
    /**
     * Stranger initiative is different from regular initiative, it applies when the character is a stranger and it actually
     * represents the initiative to approach and interact with strangers; now these characters will actually approach strangers
     * and get in their conversations if the situation allows for it
     * 
     * A value of 1 means that they will try to approach and interact with strangers at every opportunity they get, they can become
     * very forward and intrusive
     * 
     * A value of 0 means that they will never approach or interact with strangers, they will just ignore them completely
     * this is useful for very shy, introverted or socially anxious characters; but they may never really make social connections like this
     * however, they may still get approached by strangers, hence why strangerRejection exists
     * 
     * For the purposes of this engine, since you can have stranger bonds, a stranger is defined as someone with whom the character has no bond at all
     * or a stranger bond with very few interactions
     */
    strangerInitiative: number;
    /**
     * Stranger rejection represents how likely the character is to reject interactions from strangers
     * when approached or interacted with by them; higher means more likely to reject
     * 
     * A value of 1 means that they will always reject interactions from strangers, they may be very standoffish or socially anxious
     * 
     * A value of 0 means that they will always accept interactions from strangers, they may be very open and friendly to new people
     * 
     * For the purposes of this engine, since you can have stranger bonds, a stranger is defined as someone with whom the character has no bond at all
     * or a stranger bond with very few interactions
     */
    strangerRejection: number;
    /**
     * Represents the likelihood of the character to perform an stereotypical autistic reaction in a conversation or social interaction
     * Note that this doesn't mean you shouldn't specify autism as part of the character general description if the character is autistic
     * this is just a numeric representation of how likely they are to perform non-verbal autistic reactions, and this value should
     * not be used in high if the character is not autistic at all
     * 
     * A value of 1 means that they will always perform an autistic reaction in social interactions and conversations and be nonverbal, a full
     * value of 1 means that they will most likely never mutter a word in conversations and social interactions
     * 
     * A value of 0 means that they will never perform an autistic reaction in social interactions and conversations
     * 
     * TODO not implemented in talk.js
     */
    autism: number;
    /**
     * Schizophrenia behaviours, this is an overly simplified representation of schizophrenia that can affect characters
     * and it is used to create perception rewrites, it can also be used to simulate voices and hallucinations
     * 
     * Please check the voice for also specifying auditory hallucinations
     */
    schizophrenia: null | {
        /**
         * The way the character perceives reality altered as, for example
         * they might have objectiveEffect as them being aggressive but might perceive themselves as being calm and friendly, so the perception rewrite is how they perceive themselves, while the objective effect is how they actually are
         * 
         * eg. {{char}} perceives themselves as being calm and friendly, rewrite their expressions and actions to reflect this perception, even if they are actually being aggressive and hostile
         */
        perceptionRewrite: DEStringTemplateCharOnly;
        /**
         * Whether the perception rewrite affects the character's dialogue, for example, if they perceive themselves as being calm and friendly, they might think they
         * talk in a calm and friendly manner
         * 
         * This will also affect other characters dialogue
         */
        perceptionRewriteAffectsDialogue: boolean;
        /**
         * The objective effect that a delusional trigger causes to the character, for example
         * the character might act highly aggressive
         * 
         * eg. {{char}} is acting aggressive and hostile
         */
        objectiveEffect: DEStringTemplateCharOnly;
        /**
         * The way it affects how the character thinks and prepares for actions
         */
        thinkingEffect: DEStringTemplateCharOnly;
        /**
         * Probability of a delusional perception rewrite happening, note that if the objective effect happens the perception rewrite also happens
         * but a perception rewrite can happen without the objective effect happening, so this is a separate probability that is checked after the objective effect probability
         */
        perceptionRewriteProbability: number;
        /**
         * How likely is the objective effect to happen when a delusional trigger happens, a number between 0 and 1, higher means more likely to happen
         * 
         * This represents a random chance probability, for triggers use, objectiveEffectTrigger
         */
        objectiveEffectProbability: number;
        /**
         * The trigger that causes the objective effect to happen, for example, if the character is triggered by a specific word or phrase, or if they are triggered by a specific action or event
         */
        objectiveEffectTrigger: DEStringTemplateCharOnly | null;
    };
    /**
     * The crux of the engine, the states that define the character's behaviours
     * and how they react to different situations, the more states a character has
     * the more complex and nuanced their behaviour will be
     * 
     * Be careful, they may become deeply unpredictable with too many states
     * as states may conflict with each other and create unexpected behaviours
     * 
     * Because of how complex states may be, they should be added with scripts
     * for example, there are many default scripts to give the character, social behaviours,
     * hunger, sleep, thirst, etc... all of these are states that get added via scripts
     * 
     * You may want to create custom states for specific behaviours and you can add them
     * to many characters via their spawn script
     */
    stateDefinitions: Record<string, DECharacterStateDefinition>;
    /**
     * The bonds this character develops towards other characters in the world and how
     * it evolves.
     * 
     * The bond system is a 3 dimensional grid of sorts, basically there is a stranger bond
     * type, which is the bond towards strangers, it should probably not be very well defined, for example
     * just have bond between -100 to 0 (for stranger that give negative interactions) and 0 to 100 (for strangers that give positive interactions)
     * you can refer to bonds in the state conditions
     */
    bondSystem: DECharacterBondSystem;

    /**
     * The memory system is a set of rules that define how the character remembers things, how they forget things, and how they recall things
     * 
     * This is a very important part of the engine, as it defines how the character remembers things and how they recall them, this is important for the character to be able to remember things that happened in the past and to be able to recall them when needed
     * 
     * The memory system is also important for the character to be able to remember things that happened in the past and to be able to recall them when needed, this is important for the character to be able to remember things that happened in the past and to be able to recall them when needed
     */
    memorySystem: DECharacterMemorySystem;

    /**
     * TODO add in sysprompt about the character emotional profile
     */
    emotions: Partial<Record<DEEmotionNames, DEEmotionDefinition>>;

    /**
     * Describes how the character talks
     */
    voices: DECharacterVoices;

    /**
     * A number from 0 to 1 that represents how heroic the character is, higher means more likely to perform heroic actions and behaviours
     * this is useful for characters that are brave or like to do good deeds, it can also be used to determine how likely they are to help others in need
     * 
     * Used in the following scenarios:
     * - When a character witnesses a robbery, the engine uses their heroism score to determine how likely they are to intervene and try to stop the robbery, higher heroism means more likely to intervene and try to stop the robbery
     */
    heroism: number;

    /**
     * A number from 0 to 1 that represents how likely is the character to resort to violence when facing conflicts or threats, higher means more likely to resort to violence
     * 
     * TODO implement this in combat system
     */
    violence: number;

    /**
     * A number from 0 to 1 that represents how skeptical the character is towards new information, ideas, or experiences, higher means more likely to be skeptical and question things rather than accepting them at face value
     * A value too high may make a character rather paranoid and distrusting, while a value too low may make them gullible and naive, so be careful when setting this value
     * 
     * TODO implement this in talk.js
     */
    skepticism: number;

    /**
     * A number from 0 to 1 that is somewhat similar to skepticism, except this represents the likelihood to run contrary to the other character given
     * information, ideas or experiences, without any real reason to do so, higher means more likely to be antagonistic and run contrary to the other character
     * 
     * Some antagonism is good for characters, as this reduces the LLM from being too agreeable
     * 
     * TODO implement this in talk.js
     */
    antagonism: number;

    /**
     * The drive for a character to correct the other character when they are wrong, higher means more likely to correct the other character when they are wrong
     * 
     * TODO implement this in talk.js
     */
    correctiveness: number;

    /**
     * The drive for a character to ask questions and be curious about things, higher means more likely to ask questions and be curious about things
     * 
     * TODO implement this in talk.js
     */
    inquisitiveness: number;

    /**
     * A number from 0 to 1 that represents how likely is the character to speculate about things, higher means more likely to speculate and make assumptions about things
     * 
     * This also represents their likelihood to make hypotheses and theories about things, predictions, etc...
     * 
     * TODO implement this in talk.js
     */
    speculativeness: number;

    /**
     * Plays a role with speculativeness, but this represents how likely is the character to be deductive and logical about things, higher means more likely to be deductive and logical about things
     * 
     * TODO implement this in talk.js
     */
    deductiveness: number;

    /**
     * Determines how a character fights and their fighting style
     *
     * TODO implement this in combat system
     * TODO add to wizard
     */
    combat: DEStringTemplateCharAndOther[];

    /**
     * A number from 0 to 1 that represents
     * the probability of a character to be curious about things, and ask questions about them,
     * specially when presented with new information or experiences, higher means more likely to be curious and ask questions
     * 
     * TODO implement this in talk.js
     */
    curiosity: number;

    /**
     * A number from 0 to 1 that represents how likely is the character to seek out new experiences, adventures, and challenges, higher means more likely to seek out new experiences and take risks
     * 
     * TODO implement this in talk.js
     */
    adventurousness: number;

    /**
     * A number from 0 to 1 that represents how much the character enjoys or seeks out sexual activities and interactions, higher means more likely to do it and repeat
     * do not make it 1, or the character will likely become insatiable
     */
    libido: number;

    // TODO implement all these from social simulation in bonds and talk to generate the internal description
    // currently it is not done, also species, speciesType, groupBelonging and race are taken to the MinimalCharacterReference too
    /**
     * List of things this character is attracted to
     */
    attractions: DEAttraction[];
    /**
     * List of species that this character dislikes
     */
    dislikesSpecies?: string[] | null;
    /**
     * List of races that this character dislikes,
     * yes you can make the character racist
     */
    dislikesRaces?: string[] | null;
    /**
     * List of groups or social categories that this character dislikes
     */
    dislikesGroups?: string[] | null;
    /**
     * list of ids for likes, must be available in interests object
     */
    likes: string[];
    /**
     * list of ids for dislikes, must be available in interests object
     */
    dislikes: string[];
    /**
     * Objective Family ties with other characters
     * does not mean the character knows this
     */
    objectiveFamilyTies: Record<string, DEFamilyTie>;

    /**
     * Relevant only for the non-LLM powered social simulation system
     * which uses more basic rules and mechanics to simulate social interactions and relationships between characters in a more deterministic way, without relying on LLM reasoning for every single interaction
     * 
     * It may also inject extra information into the character's general description to help the LLM reason about their social preferences and attractions
     * when using LLM mode
     * 
     * TODO what this is wander
     */
    socialSimulation: {
        /**
         * Allows characters to have sex with each other once they reach a certain bond level
         */
        sexUnlocksAtBond?: number;
        /**
         * Allows characters to have sex with each other once they reach a certain bond 2 level
         */
        sexUnlocksAtBond2?: number;
        /**
         * A number from 0 to 1 that represents how much the character likes to gossip and talk about other characters, higher means more likely to gossip and talk about others, this is useful for characters that are nosy or enjoy social interactions that involve talking about others, it can also affect how they interact with other characters and how they perceive them based on the gossip they hear and spread
         */
        gossipTendency: number;
    };

    /**
     * Self asked questions to evolve bond system and trigger states
     */
    triggers: Array<DECharacterYesNoQuestion | DECharacterNumericQuestion | DECharacterTextQuestion>;
}

declare type DEAskPerTypeCharacters = "conversing_or_mentioned_character" | "conversing_character" | "potential_character_causants_of_state" | "character_causants_of_state" | "conversing_family_members";

declare interface DEStoryFragmentMatchOptions {
    analyzeDialogue: boolean;
    /** Stop after the first candidate whose confidence reaches this inclusive threshold. */
    stopAtFirstMatchWithConfidenceGreaterThanEq: number;
}

/** Matches in input order through the cutoff, and the maximum confidence among them (zero when empty). */
declare type DEStoryFragmentMatchResult<TKey extends "theme" | "statement"> = {
    matches: Array<Record<TKey, string> & { confidence: number }>;
    confidence: number;
};

declare interface DEStoryFragment {
    asObservedBy: "story-master" | "character" | "average-observer";
    characterId: string;
    messages: Array<{
        content: Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>;
        /**
         * Only available when querying with "story-master" perspective, otherwise it will be an empty object. The keys are character ids
         * and then the name in perspective of the character and the content of the message in perspective of the character, which may be different from the actual content of the message if the character is hallucinating or delusional
         */
        perspectiveContent: Record<string, { name: string; content: Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination> }>;
        name: string;
        characterId: string | null;
        storyMaster: boolean;
        id: string | null;
        conversationId: string | null;
        onlySeenByCharacterIdNames: string[] | null;
        unprocessed: boolean;
    }>;
    conversingCharacters: string[];
    mentionedCharacters: string[];
    potentialActors: string[];
    lastPerspectiveId: string | null;
}

/** Mutable scratch storage shared by the guards and question factory for one trigger run. */
declare type DETriggerState = Record<string, any>;

declare type DETriggerQuestion<TTemplate, TAnswer> = (state: DETriggerState) => PromiseOrNot<
    { question: TTemplate; answer?: never } | { answer: TAnswer; question?: never }
>;

declare interface DECharacterQuestionBase {
    /**
     * Whether the question is about the character's perceived reality or actual reality.
     * normally they are the same, unless the character is hallucinating or delusional
     */
    reality: "perceived" | "actual";
    /** Optional structured-cloneable initial state. Each invocation, including a chained trigger, gets a fresh copy. */
    state?: DETriggerState;
    /**
     * Checked once after target filtering. Return false to skip the question for every target.
     * Please use DE.utils.narrationAndDialogue.storyFragmentMatchesTheme here for broad theme checks.
     */
    runIf?: (character: DECompleteCharacterReference, state: DETriggerState) => PromiseOrNot<boolean>;
    /**
     * Whether this trigger would run after the character is dead and is a corpse
     */
    runAfterDeath?: boolean;
}

declare type DECharacterQuestionWithAskPerForCharacters<TAnswer = boolean> = DECharacterQuestionBase & {
    /**
     * The question to run, has access to {{other}} and {{other_family_relation}}
     */
    question: DETriggerQuestion<DEStringTemplateCharAndOther, TAnswer>;
    /**
     * Restrict character targets to potential actors. Use "unfiltered" to skip this filter.
     * @default "potential_actors"
     */
    askPerFilter?: "potential_actors" | "unfiltered";
    /** Please use DE.utils.narrationAndDialogue.storyFragmentEntailsStatment or
     * DE.utils.narrationAndDialogue.storyFragmentContradictsStatment here for target-specific statements.
     * Return false to skip this target after runIf succeeds. */
    runIfPer?: (fragment: DEStoryFragment, character: DECompleteCharacterReference, otherChar: DECompleteCharacterReference, otherFamilyRelation: DEFamilyRelation | null, state: DETriggerState) => PromiseOrNot<boolean>;
} & (
        | { askPer: Exclude<DEAskPerTypeCharacters, "potential_character_causants_of_state" | "character_causants_of_state"> }
        | { askPer: "potential_character_causants_of_state" | "character_causants_of_state"; askPerState: string }
    );

declare type DECharacterQuestionWithAskPerForCharactersWithLikelyhoodAndCorrection = DECharacterQuestionWithAskPerForCharacters & {
    /**
     * The likelihood of the question being checked, a number from 0 to 1, higher means more likely to be checked
     */
    likelihood: number;
    /**
     * The action correction the character will attempt to make to the other character if the answer is Yes, has access to {{other}} and {{other_family_relation}}
     */
    correction: DEStringTemplateCharAndOther;
};

declare type DECharacterQuestionWithAskPerForCausants<TAnswer = boolean> = Extract<
    DECharacterQuestionWithAskPerForCharacters<TAnswer>,
    { askPer: "potential_character_causants_of_state" | "character_causants_of_state" }
>;

declare type DECharacterQuestionWithAskPerForObjects<TAnswer = boolean> = DECharacterQuestionBase & {
    /**
     * The question to run, has access to {{other}
     * Note that {{other_family_relation}} does not make sense in this context as the other is an object, so it should not be used in the question template
     */
    question: DETriggerQuestion<DEStringTemplateCharAndItem, TAnswer>;
    /**
     * Now the question has {{item}}
     */
    askPer: "object_causants_of_state";
    askPerState: string;
    /**
     * Objects cannot be potential actors.
     * @default "unfiltered"
     */
    askPerFilter?: "unfiltered";
    /** Please use DE.utils.narrationAndDialogue.storyFragmentEntailsStatment or
     * DE.utils.narrationAndDialogue.storyFragmentContradictsStatment here for target-specific statements.
     * Return false to skip this target after runIf succeeds. */
    runIfPer?: (fragment: DEStoryFragment, character: DECompleteCharacterReference, item: DEStateCauseCausantObject, state: DETriggerState) => PromiseOrNot<boolean>;
};

declare type DECharacterQuestionWithoutAskPer<TAnswer = boolean> = DECharacterQuestionBase & {
    /** Please use DE.utils.narrationAndDialogue.storyFragmentEntailsStatment or
     * DE.utils.narrationAndDialogue.storyFragmentContradictsStatment here for target-specific statements.
     * Return false to skip this target after runIf succeeds. */
    runIfPer?: (fragment: DEStoryFragment, character: DECompleteCharacterReference, state: DETriggerState) => PromiseOrNot<boolean>;
    /**
     * The question to run
     */
    question: DETriggerQuestion<DEStringTemplateCharOnly, TAnswer>;
    askPer?: undefined;
    askPerFilter?: never;
};

/**
 * Remove inherited routing from each question variant without collapsing its answer type.
 * Chained questions use the parent's character/item context, including for nested chains.
 * Answer callbacks are optional for chained questions.
 */
declare type DEChainedQuestion<TQuestion> = TQuestion extends unknown
    ? Omit<TQuestion, "askPer" | "askPerState" | "onValue" | "onNumber" | "onText">
    & Partial<Pick<TQuestion, Extract<keyof TQuestion, "onValue" | "onNumber" | "onText">>>
    & { askPer?: never; askPerState?: never }
    : never;

declare type DEQuestionAnswer = { yes_no: boolean; numeric: number; text: string };

/** Returns the parsed answer, or undefined if the question is skipped or its numeric answer is invalid. */
declare type DEQuestionChain<TAskPer extends DEAskPerTypeCharacters | "object_causants_of_state" | undefined = undefined> = <
    TQuestion extends DEChainedQuestion<Extract<
        DECharacterYesNoQuestion | DECharacterNumericQuestion | DECharacterTextQuestion,
        [TAskPer] extends [undefined] ? { askPer?: undefined } : { askPer: TAskPer }
    >>,
>(trigger: TQuestion) => Promise<DEQuestionAnswer[TQuestion["type"]] | undefined>;

declare type DECharacterYesNoQuestion =
    | (DECharacterQuestionWithAskPerForCharacters & {
        /**
         * A cooldown for the question to be asked again, if the answer is yes
         * 
         * TODO implement this cooldown
         */
        yesCooldownMinutes?: number | ((character: DECompleteCharacterReference, otherChar: DECompleteCharacterReference | null) => number);
        type: "yes_no"; onValue: (
            answer: boolean,
            character: DECompleteCharacterReference,
            otherChar: DECompleteCharacterReference | null,
            otherFamilyRelation: DEFamilyRelation | null,
            otherRelationship: string | null,
            chain: DEQuestionChain<DEAskPerTypeCharacters>,
        ) => Promise<void> | void;
    }) | (DECharacterQuestionWithAskPerForObjects & {
        /**
         * A cooldown for the question to be asked again, if the answer is yes
         * TODO implement this cooldown
         */
        yesCooldownMinutes?: number | ((character: DECompleteCharacterReference, item: string) => number);
        type: "yes_no"; onValue: (
            answer: boolean,
            character: DECompleteCharacterReference,
            item: string,
            chain: DEQuestionChain<"object_causants_of_state">,
        ) => Promise<void> | void;
    }) | (
        DECharacterQuestionWithAskPerForCausants & {
            /**
             * A cooldown for the question to be asked again, if the answer is yes
             * TODO implement cooldown system
             */
            yesCooldownMinutes?: number | ((character: DECompleteCharacterReference, otherChar: DECompleteCharacterReference | null) => number);
            type: "yes_no"; onValue: (
                answer: boolean,
                character: DECompleteCharacterReference,
                otherChar: DECompleteCharacterReference | null,
                otherFamilyRelation: DEFamilyRelation | null,
                otherRelationship: string | null,
                chain: DEQuestionChain<DEAskPerTypeCharacters>,
            ) => Promise<void> | void;
        }
    )
    | (DECharacterQuestionWithoutAskPer & { type: "yes_no"; onValue: DEYesNoQuestionCallback; });

declare type DEYesNoQuestionCallback = (
    answer: boolean,
    character: DECompleteCharacterReference,
    chain: DEQuestionChain
) => Promise<void> | void;

declare type DECharacterNumericQuestion =
    | (DECharacterQuestionWithAskPerForCharacters<number> & {
        type: "numeric"; onNumber: (
            answer: number,
            character: DECompleteCharacterReference,
            otherChar: DECompleteCharacterReference | null,
            otherFamilyRelation: DEFamilyRelation | null,
            otherRelationship: string | null,
            chain: DEQuestionChain<DEAskPerTypeCharacters>,
        ) => Promise<void> | void;
    }) | (DECharacterQuestionWithAskPerForObjects<number> & {
        type: "numeric"; onNumber: (
            answer: number,
            character: DECompleteCharacterReference,
            item: string,
            chain: DEQuestionChain<"object_causants_of_state">,
        ) => Promise<void> | void;
    }) | (
        DECharacterQuestionWithAskPerForCausants<number> & {
            type: "numeric"; onNumber: (
                answer: number,
                character: DECompleteCharacterReference,
                otherChar: DECompleteCharacterReference | null,
                otherFamilyRelation: DEFamilyRelation | null,
                otherRelationship: string | null,
                chain: DEQuestionChain<DEAskPerTypeCharacters>,
            ) => Promise<void> | void;
        }
    )
    | (DECharacterQuestionWithoutAskPer<number> & { type: "numeric"; onNumber: DENumericQuestionCallback; });

declare type DENumericQuestionCallback = (
    answer: number,
    character: DECompleteCharacterReference,
    chain: DEQuestionChain,
) => Promise<void> | void;

declare type DECharacterTextQuestion =
    | (DECharacterQuestionWithAskPerForCharacters<string> & {
        type: "text"; grammar?: string; onText: (
            answer: string,
            character: DECompleteCharacterReference,
            otherChar: DECompleteCharacterReference | null,
            otherFamilyRelation: DEFamilyRelation | null,
            otherRelationship: string | null,
            chain: DEQuestionChain<DEAskPerTypeCharacters>,
        ) => Promise<void> | void;
    }) | (DECharacterQuestionWithAskPerForObjects<string> & {
        type: "text"; grammar?: string; onText: (
            answer: string,
            character: DECompleteCharacterReference,
            item: string,
            chain: DEQuestionChain<"object_causants_of_state">,
        ) => Promise<void> | void;
    }) | (
        DECharacterQuestionWithAskPerForCausants<string> & {
            type: "text"; grammar?: string; onText: (
                answer: string,
                character: DECompleteCharacterReference,
                otherChar: DECompleteCharacterReference | null,
                otherFamilyRelation: DEFamilyRelation | null,
                otherRelationship: string | null,
                chain: DEQuestionChain<DEAskPerTypeCharacters>,
            ) => Promise<void> | void;
        }
    )
    | (DECharacterQuestionWithoutAskPer<string> & { type: "text"; grammar?: string; onText: DETextQuestionCallback; });

declare type DETextQuestionCallback = (
    answer: string,
    character: DECompleteCharacterReference,
    chain: DEQuestionChain,
) => Promise<void> | void;

declare type DEFamilyRelation = "parent" | "sibling" | "child" | "spouse" | "cousin" | "uncle" | "aunt" | "grandparent" | "grandchild" | "niece" | "nephew" | "other" | "step parent" | "step child" | "step sibling" | "half sibling" | "step grandparent" | "step grandchild";

declare interface DEFamilyTie {
    relation: DEFamilyRelation;
}

declare interface DECharacterInterest {
    /**
     * An unique id for this interest, useful to identify it
     * eg. "football", "politics", "sports", "cooking", "cleaning", "dancing", etc...
     * try to keep it lowercase
     */
    id: string;
    /**
     * A simple description that should be preceeded by the character name likes to
     * eg. "character likes to..."
     * eg. "talk about sports", "talk about politics", "doing sports", "doing chores", etc...
     */
    simple: string;
    /**
     * A string where the task is specified as being done with other characters, using {{others}} to refer to them
     * eg. "{{chars}} are playing sports together", "{{chars}} are talking about politics together"
     */
    template: DEStringTemplate | DEStringTemplate[];
    // /**
    //  * The species that this peference applies to
    //  */
    // species?: string | null;
    // /**
    //  * The race that this peference applies to
    //  */
    // race?: string | null;
    // /**
    //  * The group or social category that this preference applies to, for example, a character may like to talk about sports with other athletes, so the group could be "athletes", or a character may like to do chores with their family members, so the group could be "family", etc...
    //  */
    // group?: string | null;
}

declare interface DEAttraction {
    towards: "male" | "female" | "ambiguous" | "any";
    /**
     * Whether the attraction includes family members too, what they believe is their family member
     * default is false
     */
    includeFamily?: boolean | DEFamilyRelation[];
    /**
     * How picky the character is towards this attraction, from 0 to 1, higher means more picky, for example, a character with a pickyness of 1 towards males
     * basically needs the hottest and most attractive male only
     */
    pickiness: number;
    /**
     * Specifies the sex that this attraction applies to, while towards is only the gender presentation
     */
    sex?: "male" | "female" | "intersex" | "any";
    /**
     * The race that this attraction applies to
     */
    race?: string | null;
    /**
     * The group or social category that this attraction applies to, for example, a character may like to talk about sports with other athletes, so the group could be "athletes", or a character may like to do chores with their family members, so the group could be "family", etc...
     */
    group?: string | null;
    /**
     * The species that this attraction applies to, null or unspecified means own species
     */
    species?: string | null;
    /**
     * The type of species that this attraction applies to, for example, a character may be attracted to anthropomorphic characters, but not feral or animal characters, etc...
     */
    speciesType?: "humanoid" | "feral" | "animal";
    /**
     * The age range that this attraction applies to
     */
    ageRange: [number, number];
    /**
     * A special reason why the character is attracted to this
     * it will be prefixed as
     * 
     * `The reason why {{char}} is attracted to {{other}} is because ${specialReason}`
     */
    specialReason?: string | null;
}

declare interface DENamePool {
    mal: Array<string>;
    fem: Array<string>;
    amb: Array<string>;
}

declare interface DECharacterBondIdentity {
    /**
     * The character name that they are known as, for example, if the character is known as "Alice" to the other character, this will be "Alice"
     * it also might be different if the character is known as a nickname or a title, for example, if the character is known as "The Great Detective" to the other character, this will be "The Great Detective"
     */
    name: string;
    /**
     * Whether the name is a nickname or a title.
     */
    nickname?: boolean;
    /** True when the bond owner chose this name for the other character, regardless of acceptance. */
    assignedNotTold?: boolean;
    /**
     * Whether this is the primary name this character uses to refer to the other character, if true, this is the primary name, if false, this is a secondary name
     */
    primary?: boolean;
}

declare interface DEPerceivedGender {
    origin: "perception" | "knowledge";
    genderAppearance: "male" | "female" | "ambiguous";
    sex: "male" | "female" | "intersex" | "none";
    pronouns: "object" | "male" | "female" | "ambiguous";
}

declare interface DEBond {
    /**
     * The bond value of the character
     */
    bondValue: DEBondValue;

    /**
     * The character id that this bond is towards
     */
    towards: string;

    /**
     * Names the character learned or chose for the other character.
     */
    knowsAs: DECharacterBondIdentity[];

    /**
     * The gender that the characters sees the other character as, this is used to determine how the character perceives the other character's gender and how they refer to them
     * and what pronouns they might use to refer to them, this is not necessarily the same as the other character's actual gender, as it is based on the character's perception and understanding of the other character's gender
     */
    seesAsGender: DEPerceivedGender | null;

    /**
     * The family relation that the character sees the other character as, this is used to determine how the character perceives the other character's family relation and how they refer to them
     */
    seesAsFamilyRelation: DEFamilyRelation | null;

    /**
     * The believed tier of the character in physical altercations
     */
    believedTier: DECharacterTier | null;

    /**
     * Whether the character knows (or believes) that the other character is dead
     */
    believesDead: boolean;

    /**
     * The time when this bond was created, this is used to determine how long the bond has been active and how it has evolved over time
     */
    createdAt: DETimeDescription;

    /**
     * A name for the relationship that overrides the default one
     * for example, if they got married the relationship can be "spouse" instead of "friend" or "lover"
     * 
     * usually the default relationship names comes from the system that is used, and this allows overriding the type
     * of relationship that the character has with the other character, for example, if they are married, the relationship name can be "spouse" instead of "friend" or "lover"
     */
    relationshipNameOverride?: string | null;

    /**
     * Shifts are triggered by the TRIGGERS
     * of the character
     */
    accumulatedShifts: Array<{
        deltas: Partial<DEBondValue>;
        reason: string;
        time: DETimeDescription;
    }>

    /**
     * Things that the character learned about the other character
     * normally this is populated by the LLM
     */
    accumulatedLearnings: Array<{
        claimAboutOther: string;
        time: DETimeDescription;
    }>;
}

/**
 * The bonds of a character towards other characters, this is a map of character ids to bond descriptions
 */
declare interface DEBondDescription {
    /**
     * active bonds are the ones that are currently active and being used by the character
     */
    list: Array<DEBond>;
}

declare interface DEStateCauseCausantCharacter {
    id: string;
    type: "character";
    /**
     * A number from 0 to 1 that represents how likely is the character that was targeted by this state to accept an apology from this causant character
     * higher means more likely to accept an apology
     */
    apologizable: number;
}

declare interface DEStateCauseCausantObject {
    id: string;
    name: string;
    type: "object";
}

declare interface DEStateCause {
    /**
     * The description of a cause should be able to be preceeded by the character name in question
     * eg.
     * 
     * "was hit in the face"
     * 
     * this way when injected it will be injected as
     * 
     * "{{char}} was hit in the face, done by {{causant}}"
     * 
     * Provided that the causant exists and is a character, if not it will just be
     * 
     * "{{char}} got hit in the small toe, caused by {{eg. desk}}"
     */
    description: string;
    causant?: DEStateCauseCausantCharacter | DEStateCauseCausantObject;
}

declare interface DEApplyingState {
    state: string;
    /**
     * Whether the state is currently in a relieving state
     */
    relieving: boolean;
    intensity: number;
    causes: Array<DEStateCause> | null;

    /**
     * The time when this state was first activated that was contiguous with the current state
     * as in the character did not relieve or have the state removed in between inference cycles
     * it just kept being active
     */
    contiguousStartActivationTime: DETimeDescription;
    /**
     * The amount of inference cycles ago when this state was first activated that was contiguous with the current state
     * as in the character did not relieve or have the state removed in between inference cycles
     * it just keeped being active
     * 
     * This number is zero for states that were activated during this inference cycle
     * 
     * TODO is not being updated
     */
    contiguousStartActivationCyclesAgo: number;
}

declare interface DETimeDescription {
    /** Whole seconds since 1970-01-01T00:00:00Z. */
    time: bigint;
}

declare interface DETimeDurationDescription {
    /** Elapsed time in whole SI seconds. */
    inSeconds: bigint;
}

/**
 * The alias is meant mostly for adding a character such as
 * eg. the contact is "Alice" but the alias is "Police Station"
 * but Alice is the dispatcher at the police station, this needs
 * a character to operate the communication device
 */
declare interface DECommunicationContact {
    character: string;
    alias: string | null;
}

// TODO
declare interface DEDisableCommunicationDeviceQuestionWithReason {
    question: DEStringTemplate;
    reason: string;
    enableBackQuestion: DEStringTemplate | null;
}

declare interface DEItemCommunicationDeviceProperties {
    /**
     * Whether this item is a communication device like a phone, radio, computer, etc...
     * that allows the character to communicate with others remotely
     */
    isCommunicationDevice: boolean;
    /**
     * Whether the communication device is enabled or not, if not enabled
     * the character cannot use it to communicate with others
     */
    disabled: boolean;
    /**
     * The reason why the communication device is disabled, null if enabled
     * eg. ran out of battery, no signal, broken, etc...
     */
    disabledReason: string | null;
    /**
     * The communication lines (eg. phone numbers, radio frequencies, user IDs, etc...) associated with this communication device
     * that the character can use to communicate with others remotely, another character must have a communication device
     * of the same type in order to communicate with them
     */
    communicationLines: Array<string>;
    /**
     * A distance limit in kilometers for this communication device, null means no limit
     */
    distanceLimitKm: number | null;
    /**
     * The IDs of characters that can be contacted using this communication device
     * this is useful to restrict communication to specific characters only
     */
    canContact: Array<DECommunicationContact>;
    /**
     * A question template to ask about a character use {{other}} to refer to the other character, for example
     * if this is a phone: "has {{char}} sucessfully recieved {{other}}'s phone number?"
     * or "has {{char}} transferred {{other}}'s contact info to their phone?"
     */
    addContactQuestions: Record<string, DEStringTemplate>;
    /**
     * A question template to ask about why the communication device is disabled
     */
    disableQuestionsWithReasons: Record<string, DEDisableCommunicationDeviceQuestionWithReason>;
    reenableQuestion: DEStringTemplate | null;
    /**
     * eg. for a phone it could be "{{char}} is getting a call from {{other}}, will {{char}} answer?"
     * allow for multiple templates for variety, the key is an identifier
     * and should be shared with beingContactedPersonalToPublic
     * 
     * Note that for beingContactedPersonal to trigger, the item must have an owner
     * 
     * if the template doesn't end in a question mark it should be an statement
     * such as "yes" or "no" specifying if the character answers or not
     */
    beingContactedPersonal: Record<string, DEStringTemplate>;
    /**
     * eg. for a phone it could be "{{char}}'s phone is ringing"
     * 
     * If specified as a question it should be a yes/no question such as
     * "{{char}}'s phone is ringing, will {{other}} answer for them?"
     * 
     * A bit rude but it may be useful in some scenarios
     * 
     * This triggers when the character is not carrying or wearing the communication device
     * but others can see/hear it ringing/alerting/etc...
     * 
     * If the item doesn't have an owner this is the default way to handle any contact
     */
    beingContactedPublic: Record<string, DEStringTemplate>;
}

/** Sensory resolution only; does not establish location, distance or line of sight. */
declare type DEVisibility = "invisible" | "perceived" | "visible";

declare interface DEItem {
    /**
     * A unique global identifier for this item, it should be unique across all items in the world, and should not change over time, even if the item is destroyed or removed from the world, this id should remain the same for that item
     * a transformation or breaking allows for a new id since the item was transformed or broken into a new item, but the original item id should remain the same
     */
    id: string;
    /**
     * A classification for this item, this is useful for grouping items together, for example, a sword may have a class of "weapon", or a potion may have a class of "consumable", etc...
     * mostly used to force items to fit into another container, for example a magazine pouch may only fit items of class "magazine", or a weapon rack may only fit items of class "weapon", etc...
     */
    classes?: Array<string> | null;
    /**
     * The name of the item, this is what the character will refer to when talking about it, and what the character will use to identify it in their inventory or when interacting with it
     */
    name: string;
    /**
     * Whether this item is one of a kind, meaning that there is only one of this item in the world
     */
    oneOfAKind?: boolean;
    /**
     * On the contrary of oneOfAKind, this means that this item is a common item
     */
    common: boolean;
    /**
     * A relative position to the parent item that it is on top or containing, or relative to the character that is carrying it, for example, a backpack may be on the back of the character, or a phone may be in the character's pocket, this is useful for determining where the item is located in relation to other items or characters
     * the position should be simple, eg, "on the back", "in the pocket", "on the head", "in the hand", etc...
     * for an object "on the corner of the table", etc... it should not mention other objects or characters and must be relative to the parent
     */
    relativePosition?: string | null;
    volumeLiters: number;
    weightKg: number;
    description: string;
    state: {
        opened?: boolean;
        tags?: Array<string>;
        [key: string]: any;
    };
    metadata: Record<string, any>;
    consumableProperties?: {
        calories: number;
        hydrationLiters: number;
    } | null;
    /**
     * Whether this item covers nakedness when worn
     */
    wearableProperties?: {
        coversTopNakedness: boolean;
        coversBottomNakedness: boolean;
        underwear: boolean;
        preferredGender: "male" | "female" | "any";
        /**
         * Prevents this item from being randomly spawned and duplicated on a character, for example
         * a legendary robe should not be randomly given to a character, the random clothing spawn
         * system is used when the World does not handle clothing for a naked character that requests
         * to be dressed, so this boolean prevents that system from randomly giving this item to a character.
         * 
         * This should also be used if the item is too specific to a body size or type, as the standard
         * clothing spawn system will copy and resize the item to fit.
         * 
         * Normally the world should handle clothing for characters, the world script might ignore this boolean attribute, but the engine cares.
         */
        noRandomClothingSpawn?: boolean;
        /**
         * The minimum and maximum volume in liters that this item is meant to fit when worn by the character
         */
        volumeRangeMinLiters: number;
        volumeRangeMaxLiters: number;
        /**
         * When an item is too tight, how much will it stretch to fit without breaking, this is useful for things like elastic clothing that
         * can fit tightly and snuggly
         */
        volumeRangeFlexibilityLeewaySnug: number;
        /**
         * When an item is too lose, how big can it be to still be considered wearable and not just fall down
         */
        volumeRangeFlexibilityLeewayLoose: number;
        /**
         * Traits that get added to the fitness of the item being worn regardless of fit, for example, a suit may have "looks sharp", "looks professional" regardless of fit
         */
        otherFitmentTraitsAny?: Array<string>;
        /**
         * Traits that get added to the fitness of the item
         * being worn when the worn is ideal
         * for example, a suit may have "looks sharp", "looks professional"
         */
        otherFitmentTraitsIdeal?: Array<string>;
        /**
         * Traits that get added to the fitness of the item when
         * they fit snugly, for example, a tight dress may have "sexy", "revealing", "restricts movement" etc...
         */
        otherFitmentTraitsSnug?: Array<string>;
        /**
         * Traits that get added to the fitness of the item when
         * they are loose, for example, a loose dress may have "comfortable", "baggy", "hides figure" etc...
         */
        otherFitmentTraitsLoose?: Array<string>;
        /**
         * The extra body volume in liters that this item adds
         * when worn by the character, useful for bulky clothing
         * or armor that adds volume to the character wearing it
         * this also prevents too much layering of clothing or anything
         * akin to that
         */
        extraBodyVolumeWhenWornLiters: number;
        /**
         * Useful for mecha suits and similar items that may be very heavy
         * but weightless when worn by the character, basically the item
         * provides extra strength to the character wearing it, maybe
         * even exceeding
         */
        addedCarryingCapacityKg: number;
        /**
         * Useful again for mecha suits and similar items that provide
         * extra carrying volume to the character wearing it
         */
        addedCarryingCapacityLiters: number;
        fullyProtectsFromWeathers?: Array<string>;
        partiallyProtectsFromWeathers?: Array<string>;
        negativelyExposesToWeathers?: Array<string>;

    } | null;
    carriableProperties?: {
        fullyProtectsFromWeathers?: Array<string>;
        partiallyProtectsFromWeathers?: Array<string>;
        negativelyExposesToWeathers?: Array<string>;
    } | null;
    containerProperties?: {
        capacityKg: number;
        capacityLiters: number;
        canSeeContentsFromOutside: boolean;
        /**
         * Whether the container can be opened or not, for example, a box can be opened, but a sealed bag cannot
         * use (opened: true) or (opened: false) in the item state to specify if the container is opened or closed
         */
        openable: boolean;
        /**
         * Whether it can be closed again after being opened
         */
        openableResealable: boolean;
        /**
         * Whether the container has a lock or not, for example, a box may have a lock, but a bag may not
         * use (locked: true) or (locked: false) in the item state to specify if the container is locked or unlocked
         */
        usesLock?: boolean;
        /**
         * Normally the LLM will handle state updates for openable containers, but if you want to handle it yourself, set this to true and the LLM will not handle it
         * you must have a script that handles the update themselves, this might be reasonable, for example, for a keyed lockbox or some magical container that requires a special action to open or close, and the LLM cannot handle it properly
         */
        openableScriptHandled?: boolean;
        /**
         * Limit the classes of items that can be put inside this container, for example, a magazine pouch may only accept items of class "magazine", or a weapon rack may only accept items of class "weapon", etc...
         * if null or not specified, any item can be put inside the container provided it fits in volume and weight
         */
        onlyAcceptsClasses?: Array<string> | null;
        /**
         * Whether the container is rigid or flexible, a rigid container does not take
         * more volume when more items are put inside it, while a flexible container grows in volume with the items put inside it
         * so keep in mind the volume of a flexible container
         * 
         * By default containers are rigid, but you can specify them as flexible for things like bags, backpacks, etc... that grow in volume as you put more items inside them
         * then specify the smallest volume that the container takes when empty as the volumeLiters of the item, and then the extra volume that it takes when full as the capacityLiters minus the volumeLiters, that way you can have a flexible container that grows in volume as you put more items inside it, up to its maximum capacity
         */
        structure: "rigid" | "flexible";

        /**
         * Characters inside this item in one way or another are fully protected from these weathers,
         * for example, a plastic box may fully protect from rain, provided the character fits
         */
        fullyProtectsFromWeathers?: Array<string>;
        /**
         * Characters inside this item in one way or another are partially protected from these weathers,
         * for example, a cardboard box may partially protect from rain, provided the character fits
         */
        partiallyProtectsFromWeathers?: Array<string>;
        /**
         * Characters inside this item in one way or another are negatively exposed to these weathers,
         * for example, a metal box may negatively expose characters to lightning, provided the character fits
         */
        negativelyExposesToWeathers?: Array<string>;
    } | null;

    /**
     * A weapon properties, technically any item can be used as a weapon, but this is for items that are specifically designed to be used as weapons, for example, a sword, a gun, a bow, etc...
     * this is useful for determining how effective the weapon is against different tiers of characters, and what tier of characters can wield it properly
     * 
     * TODO
     * TODOWEAPONS
     */
    weaponProperties?: {
        /**
         * Whether the weapon is improvised or not, for example, a chair can be used as an improvised weapon, but a sword is not an improvised weapon
         * default true for non-weapon explicit objects
         */
        improvised: boolean;
        /**
         * Whether the weapon needs to be lifted/carried to be used (default non-weapon explicit object, true)
         */
        needsCarrying: boolean;
        /**
         * The way the weapon attacks, a proper description (default non-weapon explicit object, "blunt damage")
         */
        attackMechanism: string;
        /**
         * The maximum tier this weapon can hurt (default non-weapon explicit object the same tier as the carrier)
         */
        damageTier: DECharacterTier;
        /**
         * It should be above the damage tier, once the weapon hits someone this tier or above it results
         * in its own destruction, for example, say you have a long stick, it can hurt a human, it can hit a superhuman and not hurt them, but if it hits something much stronger than a superhuman, it will break.
         * The default tank tier is "human" level for non-weapon explicit objects.
         * 
         * What this causes is that every single item that is not an explicit weapon, eg. a chair, will just break in a battle of superhumans so they cannot be used
         * to enhance their own combat, otherwise the LLM might just pick random stuff
         * 
         * If the damage tier is higher than the tank tier, then the weapon will break and cause the damage at the same time.
         * 
         * Guess that is good for say, a glass bottle.
         */
        tankTier: DECharacterTier;
        /**
         * The minimum tier required to wield this weapon (default non-weapon explicit object, null)
         */
        minTier: DECharacterTier | null;
        /**
         * The maximum tier that can wield this weapon, if a character is above this tier they cannot wield it properly, for some effect (default non-weapon explicit object, null)
         */
        maxTier: DECharacterTier | null;
        /**
         * This is the effect that happens when a character is below the minimum tier required to wield this weapon (default non-weapon explicit object, null)
         */
        underMinTierEffect: string | null;
        /**
         * This is the effect that happens when a character is above the maximum tier allowed to wield this weapon (default non-weapon explicit object, null)
         */
        overMaxTierEffect: string | null;
        /**
         * This is the effect that happens when a character is within the range of tiers allowed to wield this weapon (default non-weapon explicit object, null)
         */
        inRangeEffect: string | null;
        /**
         * The maximum height in centimeters that can wield this weapon, if a character is taller than this height they cannot wield it properly, for some effect (default non-weapon explicit object, null)
         */
        maxHeightToWieldCm: number | null;
        /**
         * The maximum weight in kilograms that can wield this weapon, if a character is heavier than this weight they cannot wield it properly, for some effect (default non-weapon explicit object, null)
         */
        maxWeightToWieldKg: number | null;
        /**
         * The minimum height in centimeters that can wield this weapon, if a character is shorter than this height they cannot wield it properly, for some effect (default non-weapon explicit object, null)
         */
        minHeightToWieldCm: number | null;
        /**
         * The minimum weight in kilograms that can wield this weapon, if a character is lighter than this weight they cannot wield it properly, for some effect (default non-weapon explicit object, null)
         */
        minWeightToWieldKg: number | null;
    } | null;

    otherProperties?: {
        /**
         * Whether this object gives off the time
         */
        isClock?: "rough" | "precise";
        /**
         * Whether this object gives off the time of the year
         */
        isCalendar?: "full" | "year-only" | "day-only";
        /**
         * Whether this is a clock and is stuck at a specific time, for example, a broken clock that always shows 3:15
         */
        clockOrCalendarStuckAt?: DETimeDescription;
        /**
         * The location that this clock or calendar was made and inherits the clock system from
         */
        clockOrCalendarClockSystemFromLocation?: string;
    };

    /**
     * The maximum weight in kilograms that can be on top of this item, for example a table may have a max weight on top of 100kg, while a fragile vase may have a max weight on top of 1kg
     * if something heavier than the max weight on top is placed, the item will break
     */
    maxWeightOnTopKg: number | null;
    /**
     * The maximum volume in liters that can be on top of this item, if something greater than this volume is placed on top, the item placed will fall down into
     * the ground
     */
    maxVolumeOnTopLiters: number | null;

    /**
     * The id of the character that owns this item, null if no owner
     * this is useful for items that are owned by specific characters
     */
    owner: string | null;

    /**
     * If this item is a communication device, these are its properties
     * otherwise null or not specified
     */
    communicator?: DEItemCommunicationDeviceProperties | null;
}

declare interface DESeenItem {
    name: string;
    id: string;
    amount: number;
    carriedByCharacter: string | null;
    wornByCharacter: string | null;
    insideOrOnTopItem: {
        id: string;
        name: string;
        relation: "inside" | "on_top";
        relativePosition?: string | null;
    } | null;
}

declare interface DESeenCharacter {
    name: string;
    id: string;
}

declare type DEPosture =
    "standing" |
    "standing+fighting_stance" |
    "crawling" |
    "climbing" |
    "sitting" |
    "lying_down" |
    "lying_down+belly_up" |
    "lying_down+belly_down" |
    "lying_down+sideways" |
    "lying_down+fetal_position" |
    "lying_down+sprawled_out" |
    "lying_down+curled_up" |
    "lying_down+fighting_stance" |
    "on_all_fours" |
    "crouching" |
    "kneeling" |
    "hanging" |
    "flying" |
    "swimming" |
    "swimming+breaststroke" |
    "swimming+backstroke" |
    "swimming+freestyle" |
    "swimming+butterfly" |
    "swimming+floating" |
    "diving" |
    "sinking" |
    "squatting";

declare interface DEStateForCharacter {
    /**
     * TODO implement this, it is the health points of the character, if it reaches 0 the character is dead
     */
    hp: number;
    states: Array<DEApplyingState>;
    conversationId: string | null;
    posture: DEPosture;
    heardIdentifiers: DEConversationMessageFragmentIdentifier[];
    primaryEmotion: DEEmotionNames;
    emotionalRange: DEEmotionNames[];
    /**
     * Indicates if the character is dead, aka its deadEnd was a death scenario
     */
    dead: boolean;
    /**
     * Indicates if the character has reached a dead end that results in their permanent removal from the story
     */
    deadEnded: boolean;
    /**
     * If the character has deadEnded, the reason why it happened
     */
    deadEndReason: string | null;
    /**
     * What the character believes their own name is
     */
    believedOwnName: string | null;
    languages: Array<{
        name: string;
        /**
         * Whether it is a sign language or not
         */
        sign: boolean;
        /**
         * How fluent the character is in this language, from 0 to 1, higher means more fluent, for example, a character with a fluency of 1 is a native speaker, while a character with a fluency of 0.5 is a beginner speaker
         */
        fluency: number;
        /**
         * Whether the character is a native speaker of this language or not, this is useful for determining how well the character can understand and speak the language, for example, a native speaker will have a better understanding of idioms and slang, while a non-native speaker may struggle with them
         */
        native: boolean;
        /**
         * Whether they can recognize the language when they hear or see it
         * it is always true because that is the point of this list
         */
        recognized: true;
        /**
         * Whether the character can read and write in this language, this is useful for determining how well the character can communicate in writing, for example, a character that can read and write in a language will be able to understand written instructions and signs, while a character that cannot read or write in a language may struggle with them
         */
        forcefullyRecognizedPhrases: Array<string>;
        /**
         * All the words that the character has heard in this language and how many times they have heard them, this is useful for determining how well the character can understand and speak the language, for example, a character that has heard a word many times will be more likely to understand it when they hear it again
         */
        heardWords: Record<string, number>;
    }>;
}

declare interface DELocationSlot {
    /**
     * the id of the location slot that this slot belongs to, this is used to identify the slot
     */
    id: string;
    /**
     * Name of the slot, this is used to identify the slot in the location
     */
    name: string;
    /**
     * Description of the slot
     */
    description: DEStringTemplateCharOnly;
    /**
     * Maximum height in centimeters that can fit in this slot
     * will override location-based max height if specified
     */
    maxHeightCm?: number;
    /**
     * Maximum weight in kilograms that can fit in this slot
     * 
     * this will also be used to check how many people can fit at
     * once in the given slot
     */
    maxWeightKg: number;
    /**
     * Maximum volume in liters that can fit in this slot
     * will override location-based max volume if specified
     * 
     * this will also be used to check how many people can fit at
     * once in the given slot
     */
    maxVolumeLiters: number;
    /**
     * Names of weather systems that are fully blocked by this slot
     * will override location-based blocking if specified
     */
    slotFullyBlocksWeather?: Array<string>;
    /**
     * Names of weather systems that are only partially blocked by this slot
     * will override location-based blocking if specified
     */
    slotPartiallyBlocksWeather?: Array<string>;
    /**
     * Names of weather systems that affect this slot negatively
     * will override location-based negative effects if specified
     */
    slotNegativelyExposesCharactersToWeather?: Array<string>;
    /**
     * Arbitrary properties at this slot
     */
    state: Record<string, any>;
    /**
     * Arbitrary metadata at this slot, useful for storing information that is not part of the state but is useful for the game logic
     */
    metadata: Record<string, any>;
    /**
     * Temporary properties to use during inference cycles, they do not persist
     */
    temp: Record<string, any>;
}

declare interface DEWeatherSystemApplyingStateWithIntensity {
    stateName: string;
    intensity: number;
}

declare interface DEWeatherSystem {
    /**
     * Name of the weather system, eg. "Rain", "Sunny", "Snow"
     */
    name: string;
    /**
     * The likelihood of the weather system occurring in the world
     * an arbitrary number, a weather system with double this number will
     * be double as likely to occur
     */
    likelihood: number;
    /**
     * minimum duration of the weather system in seconds
     */
    minDurationInSeconds: number;
    /**
     * Maximum duration of the weather system in seconds
     */
    maxDurationInSeconds: number;
    /**
     * Description of the weather system's full effects on an unsheltered character.
     * Use a function to add nuance based on the character's properties or states.
     *
     * @example
     * ```js
     * fullEffectDescription: (info) => info.char.weightKg < 20
     *     ? `${info.char.name} is completely soaked and shivering uncontrollably in the heavy rain.`
     *     : `${info.char.name} is drenched by the relentless rain, shivering as the cold water soaks through their clothing.`
     * ```
     */
    fullEffectDescription: DEStringTemplateCharOnly;
    /**
     * Description of the weather system's partial effects on a partially sheltered character.
     * Use a function to add nuance based on the character's properties or states.
     *
     * @example
     * ```js
     * partialEffectDescription: (info) => info.char.weightKg < 20
     *     ? `${info.char.name} is getting wet despite the partial shelter, the cold seeping in quickly.`
     *     : `${info.char.name} is partially sheltered from the rain but still getting damp.`
     * ```
     */
    partialEffectDescription: DEStringTemplateCharOnly;
    /**
     * Description when there is no effect on a fully sheltered character.
     *
     * @example
     * ```js
     * noEffectDescription: (info) => `${info.char.name} is safely sheltered from the rain and stays completely dry.`
     * ```
     */
    noEffectDescription: DEStringTemplateCharOnly;
    /**
     * Description of the weather system effects when it is having an extra negative effect on the character
     * (e.g. they are naked, sick, or otherwise in a state that makes exposure worse).
     *
     * @example
     * ```js
     * negativelyExposedDescription: (info) => `${info.char.name} is completely exposed to the rain with no protection whatsoever, soaking to the bone and shivering at an alarming rate.`
     * ```
     */
    negativelyExposedDescription: DEStringTemplateCharOnly;
    /**
     * If a character is in this state, they are fully protected from the weather system's effects
     * eg. "WEARING_RAINCOAT" "WEARING_FULL_BODY_ARMOR" "WEARING_SPACE_SUIT"
     */
    fullyProtectingStates: Array<string>;
    /**
     * If a character is in this state, they are fully protected from the weather system's effects
     * eg. "raincoat" "body armor" "space suit"
     */
    fullyProtectingWornItems: Array<string>;
    /**
     * If a character is carrying this item, they are fully protected from the weather system's effects
     * eg. "large umbrella" "full body shield"
     */
    fullyProtectingCarriedItems: Array<string>;
    /**
     * Whether being naked (no clothes or accessories at all) makes the character fully protected from the weather system's effects
     * I mean it could be very hot weather right? :D
     */
    fullyProtectedNaked: boolean;
    /**
     * Use this script to apply full custom logic to the character when fully exposed to the weather system
     * for example, if you want to apply damage over time, or other complex effects
     * 
     * This script will be called if it cannot determine the character is fully protected from the weather system's effects
     * as a fallback
     * 
     * You should return a string value indicating whether the script handled the full effect logic
     */
    fullyProtectedTemplate?: DEStringTemplateCharOnly | null;
    /**
     * If a character is in this state, they are partially protected from the weather system's effects
     * eg. "HOLDING_UMBRELLA" "WEARING_LIGHT_JACKET"
     */
    partiallyProtectingStates: Array<string>;
    /**
     * If a character is in this state, they are partially protected from the weather system's effects
     * eg. "light jacket"
     */
    partiallyProtectingWornItems: Array<string>;
    /**
     * If a character is carrying this item, they are partially protected from the weather system's effects
     * eg. "umbrella" "large shield"
     */
    partiallyProtectingCarriedItems: Array<string>;
    /**
     * Whether being naked (no clothes or accessories at all) makes the character partially protected from the weather system's effects
     */
    partiallyProtectedNaked: boolean;
    /**
     * Use this script to apply full custom logic to the character when partially exposed to the weather system
     * for example, if you want to apply damage over time, or other complex effects
     * 
     * This script will be called if it cannot determine the character is partially protected from the weather system's effects
     * as a fallback
     * 
     * You should return a string value indicating whether the script handled the full effect logic
     */
    partiallyProtectedTemplate?: DEStringTemplate | null;
    /**
     * If a character is in this state, they are negatively affected by the weather system's effects
     * eg. "SICK" "NAKED" "INJURED"
     */
    negativelyAffectingStates: Array<string>;
    /**
     * If a character is wearing this item, they are negatively affected by the weather system's effects
     * eg. "torn clothes" "light clothing"
     */
    negativelyAffectingWornItems: Array<string>;
    /**
     * If a character is carrying this item, they are negatively affected by the weather system's effects
     * eg. "leaking container" "fragile equipment"
     */
    negativelyAffectingCarriedItems: Array<string>;
    /**
     * Whether being naked (no clothes or accessories at all) makes the character negatively affected by the weather system's effects
     */
    negativelyAffectedNaked: boolean;
    /**
     * Use this script to apply full custom logic to the character when negatively affected by the weather system
     * 
     * This script will be called if it cannot determine the character is negatively affected by the weather system's effects
     * as a fallback
     * 
     * You should return a string value indicating whether the script handled the negative effect logic
     */
    negativelyAffectedTemplate?: DEStringTemplate | null;
    /**
     * Names of states that are applied to characters while they are fully exposed to the weather system
     * eg. "WET" for rain, "SUNBURNED" for sunny weather
     */
    applyingStatesDuringFullEffect: Array<DEWeatherSystemApplyingStateWithIntensity>;
    /**
     * Names of states that are applied to characters while they are partially exposed to the weather system
     * eg. "SLIGHTLY_WET" for rain, "SLIGHTLY_SUNBURNED" for sunny weather
     */
    applyingStatesDuringPartialEffect: Array<DEWeatherSystemApplyingStateWithIntensity>;
    /**
     * Names of states that are applied to characters while they are not exposed to the weather system
     * and fully sheltered from it
     */
    applyingStatesDuringNoEffect: Array<DEWeatherSystemApplyingStateWithIntensity>;
    /**
     * Names of states that are added if they are in a negative effect state and exposed to the weather system
     */
    applyingStatesDuringNegativeEffect: Array<DEWeatherSystemApplyingStateWithIntensity>;
    /**
     * Whether to apply the states in the order they are listed in the arrays above along the duration of exposure
     * or to apply them all at once on contact with the weather system
     */
    applyStatesInOrder: boolean;
}

// TODO
declare interface DEUnlockCondition {
    /**
     * Description of the unlock condition, this will be inferenced with llm
     * eg. {{char}} inputs the code "1234" into the keypad
     */
    opensIf: DEStringTemplateCharOnly;
    /**
     * Mostly meant for the user to check if the condition is met
     * eg. has {{char}} input "1234" into the keypad?
     * The answer should be yes for the condition to be considered met
     * and the entrance to be unlocked
     */
    yesNoQuestion: DEStringTemplateCharOnly;
}

// TODO
declare interface DEEntrances {
    /**
     * Name of the entrance, eg. "front door", "keypad door", "bridge", "garage door"
     */
    name: string;
    /**
     * Description of the entrance
     */
    description: DEStringTemplateVoid;
    /**
     * Maximum height in centimeters that can fit through this entrance
     */
    maxHeightCm: number;
    /**
     * Maximum weight in kilograms that can fit through this entrance
     */
    maxWeightKg: number;
    /**
     * Maximum volume in liters that can fit through this entrance
     */
    maxVolumeLiters: number;
    /**
     * Whether the entrance is currently locked or not
     */
    isCurrentlyLocked: boolean;
    /**
     * Whether sounds can be heard from inside to outside and viceversa
     */
    canHearFromInsideOutside: boolean;
    /**
     * Whether the entrance can be unlocked from the inside without any requirements
     * eg. some doors can just be opened from the inside without a key or code
     */
    canBeUnlockedFromInsideWithoutRequirements: boolean;
    /**
     * Use this for specifying other unlock conditions like keypads, biometric scanners, etc.
     * Even locksmithing attempts, these would be yes/no questions that would be inferred to determine
     * if a character succeeded in unlocking the entrance
     */
    otherUnlockConditions: Array<DEUnlockCondition>;
    /**
     * Names of characters that can unlock this entrance regardless of other conditions
     * eg. the door may be primed to open by certain characters only
     */
    canBeUnlockedByCharacters: Array<string>;
    /**
     * Names of items that can unlock this entrance regardless of other conditions
     * eg. keys, keycards, etc.
     */
    canBeUnlockedByWithItems: Array<string>;
    /**
     * Whether the entrance automatically locks itself when interacted, as in characters
     * pass through and then it locks itself again
     * 
     * Useful for security doors and doors that should not be left open, otherwise intruders
     * could just walk in after someone else opened the door and forgot to close it
     */
    autoLocks: boolean;
}

declare interface DEClockSystem {
    name: string;
    dayLengthInSeconds: number;
    formatDay: (timeInSeconds: bigint | number) => string;
    yearLengthInSeconds: number;
    formatYear: (timeInSeconds: bigint | number) => string;
    otherSubdivisions: Record<string, {
        lengthInSeconds: number;
        format: (timeInSeconds: bigint | number) => string;
        pluralName: string;
        singularName: string;
    }>;
    formatTime: (timeInSeconds: bigint, options: {
        clockType?: "default" | "rough" | "precise"
    }) => string;
    formatDate: (timeInSeconds: bigint, options: {
        calendarType?: "default" | "full" | "year-only" | "day-only",
    }) => string;
    formatDateTime: (timeInSeconds: bigint, options: {
        clockType?: "default" | "rough" | "precise",
        calendarType?: "default" | "full" | "year-only" | "day-only",
    }) => string;
    formatTimeOfTheDay: (timeInSeconds: bigint) => string;
    formatDuration: (durationInSeconds: bigint) => string;
    formatAgo: (durationInSeconds: bigint) => string;
    formatLater: (durationInSeconds: bigint) => string;
}

declare interface DELocation {
    /**
     * Unique identifier for the location
     */
    id: string;
    /**
     * The script-given ID for the location, this is what the script will use to refer to the location
     */
    scriptGivenId: string;
    /**
     * The script that generated this location.
     * Pass engine.script to this when creating the location to track it down
     */
    script: string;
    /**
     * The name of the location, this is what the character will refer to when talking about it
     */
    name: string;
    /**
     * Description of the location
     * 
     * IMPORTANT: You should vary the description based on the time of the day to give
     * clues to the characters if it is day or night
     */
    description: DEStringTemplateCharOnlyAllowsNull;
    /**
     * Whether the location is considered safe for characters
     * for example, a home is usually safe, while a dark alley is not
     */
    isSafe: boolean;
    /**
     * Whether the location is considered private,
     * often that means only a few characters have access to it at once or it can be locked
     * eg. a bedroom is usually private, while a park is not
     */
    isPrivate: boolean;
    /**
     * Whether the location is indoors or outdoors
     */
    isIndoors: boolean;
    /**
     * Maximum height in centimeters that can fit in this location
     */
    maxHeightCm: number;
    /**
     * Maximum weight in kilograms that can fit in this location
     */
    maxWeightKg: number;
    /**
     * Maximum volume in liters that can fit in this location
     */
    maxVolumeLiters: number;
    /**
     * Arbitrary properties of the location that can be used for various purposes
     * eg. "has_fireplace": true, "number_of_windows": 3, etc...
     */
    state: Record<string, any>;
    /**
     * Temporary properties to use during inference cycles, they do not persist
     */
    temp: Record<string, any>;
    /**
     * Arbitrary metadata of the location that can be used for various purposes
     * mostly meant to use with whatever dreamengine client is used
     */
    metadata: Record<string, any>;
    /**
     * The parent location ID, null if none, this means that the location is inside another location
     * for example, a bedroom is inside a house, so the bedroom's parent would be the house location ID
     * and if the house has a city location as parent, the bedroom's grandparent would be the city location ID
     * they will share the same weather unless the child location has its own weather system
     * 
     * This is also how vehicles move, as they are locations and their parent location is the location they are currently in
     * for example, a car location's parent could be a garage location, and when the car moves, its parent location changes to the road location, etc...
     */
    parent: string | null;
    /**
     * The entrances to this location
     * for example, "front_door", "keypad", "garage_door", etc.
     * these also become interactable location slots, and can have locks
     */
    entrances: Array<DEEntrances>;
    /**
     * Slots within the location where people can move and interact with the things in the location
     */
    slots: Record<string, DELocationSlot>;
    /**
     * Names of weather systems that are fully blocked by this location
     * this will be overridden by slot-based blocking
     */
    locationFullyBlocksWeather: Array<string>;
    /**
     * Names of weather systems that are only partially blocked by this location
     * this will be overridden by slot-based blocking
     */
    locationPartiallyBlocksWeather: Array<string>;
    /**
     * Names of weather systems that negatively expose characters to the weather effects
     * And put them into a negative effect state
     */
    locationNegativelyExposesCharactersToWeather: Array<string>;
    /**
     * Weather systems that only affect this location, if not specified the parent location
     * weather systems will apply here too
     */
    ownWeatherSystem: Array<DEWeatherSystem> | null;
    /**
     * Names of the characters that are spawned in this location with instantiable names
     * child connections will inherit these names
     * 
     * This is useful when creating characters dinamically as a template, using the templating system; since
     * each character needs a unique name, the location can provide a name pool to draw from, this is useful
     * for example if you have different countries and each country has its own set of common names
     * eg. a location representing Japan may have a name pool with Japanese names, while a location
     * representing Finland may have a name pool with Finnish names
     * 
     * There is a default name pool at the world level that applies to all locations that do not have their own name pool
     * if a location has its own name pool, it will override the world name pool for characters spawned in that location, it will
     * go from parent to parent until it finds a name pool
     * 
     * The name pool should not use last names by default because the LLM can get confused with two characters having the same first or last name
     * so it is recommended to use first names only, unless you have a very specific reason to use last names too
     */
    namePool?: DENamePool;
    /**
     * The clock and calendar system that this location uses
     * if not given it will use the standard gregorian calendar and 24-hour clock system, but you can specify your own clock and calendar system for the location
     */
    clockSystem: DEClockSystem | null;
}

declare interface DEConnection {
    /**
     * Source location ID
     */
    from: string;
    /**
     * Destination location ID
     */
    to: string;
    /**
     * Maximum height capacity in centimeters for vehicles or characters using this connection
     */
    maxHeightCm: number;
    /**
     * Maximum weight capacity in kilograms for vehicles or characters using this connection
     */
    maxWeightKg: number;
    /**
     * Maximum volume capacity in liters for vehicles or characters using this connection
     */
    maxVolumeLiters: number;
    /**
     * Whether only vehicles can use this connection
     */
    onlyVehicles: boolean;
    /**
     * Types of vehicles that can use this connection
     */
    vehicleTypes: Array<string>;
    /**
     * Whether the connection is bidirectional or not
     */
    bidirectional: boolean;
    /**
     * Distance in meters between the two locations connected
     * this is used for travel time calculations
     */
    distanceMeters: number;
    /**
     * Conditions that must be met to allow passage through this connection
     * Using inference to determine if the conditions are met
     * eg. "{{char}} must be capable of flying or be carried by a flying character to pass through this connection"
     */
    otherPassageConditions: Record<string, DEStringTemplate>;
    /**
     * Arbitrary properties of the connection that can be used for various purposes
     */
    state: Record<string, any>;
    /**
     * Temporary properties to use during inference cycles, they do not persist
     */
    temp: Record<string, any>;
}

declare interface DEStatefulLocation extends DELocation {
    internalState: {
        // STATEFUL PROPERTIES
        /**
         * The current weather system affecting this location
         * children of this location will have the same weather unless they have their own weather system
         */
        currentWeather: string;
        /**
         * How long the current weather has been ongoing for
         */
        currentWeatherHasBeenOngoingFor: DETimeDurationDescription;
    }
}

declare interface DEConversationMessageNarration {
    id: string;
    type: "narration";
    /**
     * Objective fragments of the narration, these are the fragments as they actually happened in the world
     */
    objectiveFragments: Array<DEConversationMessageNarrationFragment>;
    /**
     * The fragments from the perspective of the character that listened to this message, usually these
     * are not defined unless the character has schizophrenia or other mental condition that alters their
     * perception of reality
     */
    perceivedFragments?: Array<DEConversationMessageNarrationFragment>;
    /**
     * Actual fragments that are displayed in the UI, these are embellished either from
     * objective or perceived fragments
     */
    displayFragments?: Array<DEConversationMessageNarrationFragment>;
}

declare interface DEConversationMessageThought {
    id: string;
    type: "thought";
    /**
     * Objective fragments of the thought, these are the fragments as they actually happened in the world
     */
    objectiveFragments: Array<DEConversationMessageNarrationFragment>;
    /**
     * The fragments from the perspective of the character that listened to this message, usually this
     * is the exact same, it is only kept here for consistency with the other message types
     */
    perceivedFragments?: Array<DEConversationMessageNarrationFragment>;
    /**
     * Also never really used, but kept here for consistency with the other message types, this is the fragments that are displayed in the UI
     */
    displayFragments?: Array<DEConversationMessageNarrationFragment>;
}

declare interface DEConversationMessageHallucination {
    id: string;
    type: "auditory-hallucination";
    /**
     * Name of the voice that emitted this
     */
    voiceName: string;
    /**
     * The language of the hallucination, or null for a nonverbal reaction without a language.
     */
    language: string | null;
    /**
     * Whether the hallucination is in sign language, which may affect how it is perceived by characters who can or cannot understand sign language
     */
    signLanguage: boolean;
    /**
     * The objective fragments of the dialogue, these are the fragments as they actually happened in the world
     */
    objectiveFragments: Array<DEConversationMessageDialogueFragment>;
    /**
     * The fragments from the perspective of the character that listened to this message, usually these
     * are not defined unless the character has schizophrenia or other mental condition that alters their
     * perception of reality
     */
    perceivedFragments?: Array<DEConversationMessageDialogueFragment>;
    /**
     * Embellished fragments that are displayed in the UI, these are embellished either from
     * objective or perceived fragments, and are usually embellished to make the dialogue more interesting
     */
    displayFragments?: Array<DEConversationMessageDialogueFragment>;
}


declare interface DEConversationMessageDialogue {
    id: string;
    type: "dialogue";
    /**
     * The language of the dialogue, or null for a nonverbal reaction without a language.
     */
    language: string | null;
    /**
     * Whether the dialogue is in sign language, which may affect how it is perceived by characters who can or cannot understand sign language
     */
    signLanguage: boolean;
    /**
     * The objective fragments of the dialogue, these are the fragments as they actually happened in the world
     */
    objectiveFragments: Array<DEConversationMessageDialogueFragment>;
    /**
     * The fragments from the perspective of the character that listened to this message, usually these
     * are not defined unless the character has schizophrenia or other mental condition that alters their
     * perception of reality
     */
    perceivedFragments?: Array<DEConversationMessageDialogueFragment>;
    /**
     * Embellished fragments that are displayed in the UI, these are embellished either from
     * objective or perceived fragments, and are usually embellished to make the dialogue more interesting
     */
    displayFragments?: Array<DEConversationMessageDialogueFragment>;
}

declare type DEConversationMessageDialogueFragment = DEConversationMessageDialogueFragmentText | DEConversationMessageDialogueFragmentSound;
declare type DEConversationMessageNarrationFragment = string | DEConversationMessageFragmentIdentifier;

declare interface DEConversationMessageDialogueFragmentText {
    type: "narration" | "dialogue";
    fragments: Array<string | DEConversationMessageFragmentIdentifier>;
}

declare interface DEConversationMessageDialogueFragmentSound {
    type: "sound";
    text: string;
    soundInfo: {
        sound?: DEVoiceSoundMin,
        mode?: DEVoiceModeMin,
    };
}

declare interface DEConversationMessageFragmentIdentifier {
    type: "identifier";
    text: string;
    identifiers: string[];
    foundAs: "single-character" | "single-item" | "single-location" | "single-location-slot" | "characters" | "items" | "locations" | "location-slots" | "mixed";
}

declare interface DEConversationMessage {
    /**
     * Id of the message
     */
    id: Readonly<string>;
    /**
     * Who sent this message, their character id
     * or null if it was sent by the story master or the system
     */
    characterId: string | null;
    /**
     * Whether the sender is a character
     * this is also true for the user since the user is a character too
     */
    isCharacter: boolean;
    /**
     * Whether the message was rejected by world rules or other constraints
     * and thus not actually sent
     * 
     * Basically only applies to users when they have break the rules so they can see their rejected
     * message
     */
    isRejectedMessage: boolean;
    /**
     * Whether the message is a system message, eg. narration, scene description, etc.
     */
    isStoryMasterMessage: boolean;
    /**
     * The content of the message
     */
    content: Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>;
    /**
     * Hidden content, metadata, etc...
     */
    hiddenContent?: string;
    /**
     * The time when the message was sent
     * 
     * Note that this time is a estimate, and it can overlap with other messages; use this as a "more or less" time not as an exact time
     */
    startTime: DETimeDescription;
    /**
     * The duration of time it took to do what the message describes
     * in game time
     * 
     * Note that this duration is a estimate, and it can overlap with other messages; use this as a "more or less" duration not as an exact duration
     */
    duration: DETimeDurationDescription;
    /**
     * The time when the message action ended
     * 
     * Note that this time is a estimate, and it can overlap with other messages; use this as a "more or less" time not as an exact time
     */
    endTime: DETimeDescription;
    /**
     * Whether the message is actually untimed, meaning it is unknown whether the message duration and endtime are clear
     * and they might just be zero
     */
    untimed: boolean;
    /**
     * Whether side effects for the message are still being processed
     * A message whose side effects have finished processing cannot be modified as it is deemed complete and final
     */
    isProcessingSideEffects: boolean;
    /**
     * If the message can only be seen by specific characters, their IDs
     * eg. for private thoughts, state changes, or secret messages; basically representing the character's internal monologue
     * Also true for schizophrenic characters that hear voices that no one else can hear
     * 
     * if null, the message can be seen by all participants in the conversation
     * An empty array restricts the message to story-master / omniscient views.
     */
    canOnlyBeSeenByCharacters: string[] | null;

    /**
     * The perspective message by each character, this mirrors the content but as seen from the perspective of each character (or participant) in the conversation
     * at the moment in time when the message was sent
     * 
     * Normally it won't have the thoughts of other characters
     */
    perspectiveMessageByCharacterId: {
        [characterId: string]: Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>;
    };

    /**
     * This represents something different and instead provides the id for a perspective object that represents
     * how the character saw the world at the time the message was sent, before and after
     * 
     * You need to use perspective.getPerspectiveById to get the perspective object from the utility
     * different characters might have wildly different perspectives
     */
    perspectiveByCharacterId: {
        [characterId: string]: {
            before: string;
            after: string | null;
        }
    };

    /**
     * The emotion of the message, this is used to add more nuance to the message and help the LLM understand the tone of the message
     */
    emotion: DEEmotionNames | null;

    /**
     * The emotional range of the message
     */
    emotionalRange: DEEmotionNames[] | null;
    /**
     * Arbitrary metadata for the message, this can be used to store any additional information that is not part of the message itself but is useful for the game logic
     * this one is very particularly useful metadata to store information about the state during this message, at start and at the end
     * check the onMessageBeganStreaming and onMessageEndedStreaming events to attach information to the message metadata these are engine
     * controls to determine what UI to display during the message, as the state of the game updates as messages are streaming, eg. time changes, object changes,
     * and your game might not run in real time
     */
    metadata: Record<string, any>;
}

// TODO
declare interface DEImportantEvent {
    /**
     * The id of the important event, should be totally unique
     */
    id: string;
    /**
     * The magnitude of the important event or rumor, this is an arbitrary number that represents how big or impactful the event is, it can be used to determine how likely it is to spread, how much it affects characters' beliefs, etc...
     */
    magnitude: number;
    /**
     * The description of the event or rumor
     */
    description: string;
    /**
     * A fuzzy description of the important event or rumor that applies
     * to characters too many layers away to know the full details
     */
    fuzzyDescription: string;
    /**
     * The time when the event happened, this is used to determine how recent the event is, how likely it is to be forgotten, etc...
     */
    eventTime: DETimeDescription;
    /**
     * The characters that are known to be involved in the important event
     */
    participants: Array<string>;
}

/**
 * Note that a conversation doesn't really have to be about speaking, it can be any kind of interaction
 * between characters, including non-verbal interactions, actions, etc...
 * 
 * A conversation is simply a record of an interaction that happened between characters
 * it can include messages, actions, etc...
 */
declare interface DEConversation {
    /**
     * The unique ID of the conversation
     */
    id: Readonly<string>;
    /**
     * The list of participants of the conversation, a list of ids
     * The participants of a given conversation never change, each conversation is unique to its participants
     * if a new participant joins, a new conversation is created including the new participants
     */
    participants: Array<string>;
    /**
     * The previous conversation IDs for each participant before this conversation started
     * This basically specifies the chain of conversations that led to this one
     * for each participant individually
     */
    previousConversationIdsPerParticipant: Record<string, string | null>;
    /**
     * The next conversation IDs for each participant after this conversation ended
     * This basically specifies the chain of conversations that led to this one
     * for each participant individually
     */
    nextConversationIdsPerParticipant: Record<string, string | null>;
    /**
     * The locations of each participant at the time of the conversation, this is used to keep track of where each participant was during the conversation
     */
    locations: Record<string, {
        locationId: string;
        locationNameAtTheTime: string;
        locationSlotId: string;
        locationSlotNameAtTheTime: string;
    }>;
    /**
     * Communicator used to establish the conversation, this is used to keep track of what the participants were using to communicate with each other
     */
    communicators: Record<string, {
        /**
         * The character ID of the communicator, this is the character that is actually communicating with the other participants
         * for example, if a character is using a phone to communicate with another character, the communicator is the character that is actually speaking on the phone
         */
        communicatorName: string;
        /**
         * The id of the communicator at the time of the conversation, this is used to keep track of what the communicator was called at the time of the conversation
         * this could be, for example, a phone
         */
        communicatorItemId?: string;
    }>;
    /**
     * The start time of the conversation
     */
    startTime: DETimeDescription;
    /**
     * The end time of the conversation
     */
    endTime: DETimeDescription | null;
    /**
     * The list of messages that were exchanged in the conversation
     */
    messages: Array<DEConversationMessage>;
    /**
     * Whether this conversation is a pseudo-conversation,
     * i.e., not an actual interactive conversation but an interaction
     * that ocurred between two characters without the user participating directly
     * hence no messages are recorded just some summary information
     */
    pseudoConversation: boolean;
    /**
     * The bonds at the start and end of the conversation for each participant
     * towards each other participant this allows to track how bonds evolved during the conversation
     */
    bondsAtStart: Record<string, DEBondDescription>;
    /**
     * The bonds at the start and end of the conversation for each participant
     * towards each other participant this allows to track how bonds evolved during the conversation
     */
    bondsAtEnd: Record<string, DEBondDescription> | null;
    /**
     * An short summary of a pseudo conversation and what happened in it
     * 
     * if one is not found, the LLM will be prompted to generate one
     * randomly, or whatever is set as the pseudoConversation generator in the world scripts
     * 
     * Generating summaries can be costly in terms of tokens, so it is recommended to
     * set up a pseudoConversation generator script that generates summaries
     * as part of the world scripts after each pseudo-conversation ends
     * to avoid having to generate them on demand later
     */
    pseudoConversationSummary?: string | null;
    /**
     * Arbitrary metadata of the conversation that can be used for various purposes
     * mostly meant to use with whatever dreamengine client is used
     */
    metadata: Record<string, any>;
}

declare interface DEStringTemplateInfoCharOnly {
    /**
     * Available the character invoking the template
     * Usually available, but in rare cases like in narration
     * it may not be
     */
    char: DECompleteCharacterReference,
}

declare interface DEStringTemplateInfoCharOnlyForAction extends DEStringTemplateInfoCharOnly {
    /**
     * The ids of the characters that interrupted the action, this is useful for determining how many interruptions have occurred and who caused them
     */
    interrupters: string[],
    /**
     * The number of inference cycles that have passed since the action was first triggered, this can be used to determine how long the action has been active and how many interruptions have occurred
     */
    cycles: number,
}

declare interface DEStringTemplateInfoCharOnlyAllowsNull {
    /**
     * Available the character invoking the template
     * Usually available, but in rare cases like in narration
     * it may not be
     */
    char: DECompleteCharacterReference | null,
}

declare interface DEStringTemplateInfoCharOnlyWithEmotion extends DEStringTemplateInfoCharOnly {
    /**
     * The message associated with the template
     */
    emotion: DEEmotionNames;
}

declare interface DEStringTemplateInfoCharOnlyWithBooleanBondValue extends DEStringTemplateInfoCharOnly {
    /**
     * The message associated with the template, this is only really relevant for stranger bonds
     */
    value: boolean;
}

declare interface DEStringTemplateInfoCharAndOther {
    /**
     * Available the character invoking the template
     * Usually available, but in rare cases like in narration
     * it may not be
     */
    char: DECompleteCharacterReference,

    /**
     * Only available in bond description templates
     */
    other: DECompleteCharacterReference,
    /**
     * The relationship that the bond description has, usually this is for family only
     * as it otherwise defaults to "friend" for positive bond or "foe" for negative
     */
    otherFamilyRelation: DEFamilyRelation | null,
    /**
     * The relationship with the other
     */
    otherRelationship: string | null,
}

declare interface DEStringTemplateInfoCharAndOtherWithNumericBondValue extends DEStringTemplateInfoCharAndOther {
    /**
     * The numeric value of the bond, this is only really relevant for stranger bonds
     */
    value: number;
}

declare interface DEStringTemplateInfoCharAndOthers {
    /**
     * Available the character invoking the template
     * Usually available, but in rare cases like in narration
     * it may not be
     */
    char: DECompleteCharacterReference,

    /**
     * Only available in bond description templates
     */
    others: DECompleteCharacterReference[],
}

declare interface DEStringTemplateInfoCharAndItem {
    /**
     * Available the character invoking the template
     * Usually available, but in rare cases like in narration
     * it may not be
     */
    char: DECompleteCharacterReference,

    /**
     * Only available in a special utility
     */
    item: string,
}

declare interface DEStringTemplateInfoCharAndCauses {
    /**
     * Available the character invoking the template
     * Usually available, but in rare cases like in narration
     * it may not be
     */
    char: DECompleteCharacterReference,

    /**
     * Only available in state description templates, these are the causes and causants of a given state
     */
    causes: DEStateCause[] | null,
}

declare interface DEStringTemplateInfoCharAndCausesForAction extends DEStringTemplateInfoCharAndCauses {
    /**
     * The ids of the characters that interrupted the action, this is useful for determining how many interruptions have occurred and who caused them
     */
    interrupters: string[],
    /**
     * The number of inference cycles that have passed since the action was first triggered, this can be used to determine how long the action has been active and how many interruptions have occurred
     */
    cycles: number,
}

declare interface DEStringTemplateInfoManyChars {
    /**
     * Only available in likes and dislikes description templates
     */
    chars?: DECompleteCharacterReference[],
}

declare type DEStringTemplateCharOnlyWithEmotion = string | ((
    info: DEStringTemplateInfoCharOnlyWithEmotion
) => Promise<string> | string);

declare type DEStringTemplateCharOnly = string | ((
    info: DEStringTemplateInfoCharOnly
) => Promise<string> | string);

declare type DEStringTemplateCharOnlyForAction = string | ((
    info: DEStringTemplateInfoCharOnlyForAction
) => Promise<string> | string);

declare type DEStringTemplateCharOnlyAllowsNull = string | ((
    info: DEStringTemplateInfoCharOnlyAllowsNull
) => Promise<string> | string);

declare type DEStringTemplateCharAndOther = string | ((
    info: DEStringTemplateInfoCharAndOther
) => Promise<string> | string);

declare type DEStringTemplateCharAndOtherWithNumericBondValue = string | ((
    info: DEStringTemplateInfoCharAndOtherWithNumericBondValue
) => Promise<string> | string);

declare type DEStringTemplateCharAndOthers = string | ((
    info: DEStringTemplateInfoCharAndOthers
) => Promise<string> | string);

declare type DEStringTemplateCharAndItem = string | ((
    info: DEStringTemplateInfoCharAndItem
) => Promise<string> | string);

declare type DEStringTemplateCharAndCauses = string | ((
    info: DEStringTemplateInfoCharAndCauses
) => Promise<string> | string);

declare type DEStringTemplateCharAndCausesForAction = string | ((
    info: DEStringTemplateInfoCharAndCausesForAction
) => Promise<string> | string);

declare type DEStringTemplateManyChars = string | ((
    info: DEStringTemplateInfoManyChars
) => Promise<string> | string);

declare interface DEScene {
    /**
     * The starting location ID for the initial scene
     */
    location: string;
    /**
     * The starting location slot within the starting location
     */
    locationSlot: string;
    /**
     * The narration that sets up the initial scene
     */
    narration: DEStringTemplateCharOnly;
    /**
     * An objective narration (if the standard narration is lyrical or poetic) that describes things more objectively
     */
    objectiveNarration?: DEStringTemplateCharOnly | null;
    /**
     * Characters that will be engaged with the user at the start of the scene
     * these characters will be in a conversation with the user right away
     * make sure that the characters are spawned in the location with the user
     * otherwise they won't be able to interact
     */
    engagedCharacters: Array<string | DECompleteCharacterReference> | (() => Array<string | DECompleteCharacterReference>);
    /**
     * Whether the characters will interact first in the cycle, rather than the user
     * this is useful for scenes where the characters start by talking rather than
     * the user starting the interaction
     */
    whoStarts: "characters" | "user" | "natural";
    /**
     * The initial time when the scene starts
     * it must be a date in the future, otherwise it will be ignored
     */
    time?: DETimeDescription | null;
    /**
     * Prepare the scene, modify any attributes as necessary
     * 
     * [prepareScene]
     * (characters are moved to the location, and the line of interaction prepared)
     * (first story master message about the scene)
     * [sceneStarted]
     * (items, states, bond, etc... updated)
     * (characters interact)
     * [sceneReady]
     * 
     * @param DE The DEObject representing the current state of the world
     * @param scene The DEScene object representing the scene being prepared, you can modify this object to change the scene setup as needed
     * @returns A promise that resolves to a DEScene object with the prepared scene, this allows for dynamic scene preparation based on the current state of the world
     */
    prepareScene?(scene: DEScene): Promise<DEScene | void | null>;
    /**
     * Called when the scene has started, allowing for any additional setup or actions to be performed right after the scene starts
     * 
     * [prepareScene]
     * (characters are moved to the location, and the line of interaction prepared)
     * (first story master message about the scene)
     * [sceneStarted]
     * (items, states, bond, etc... updated)
     * (characters interact)
     * [sceneReady]
     * 
     * @param DE 
     */
    sceneStarted?(scene: DEScene): Promise<void>;
    /**
     * After the scene has started and is ready for user input
     * 
     * [prepareScene]
     * (characters are moved to the location, and the line of interaction prepared)
     * (first story master message about the scene)
     * [sceneStarted]
     * (items, states, bond, etc... updated)
     * (characters interact)
     * [sceneReady]
     * 
     * @param DE 
     */
    sceneReady?(scene: DEScene): Promise<void>;
}

declare interface DEWorld {
    /**
     * Name of the world
     */
    name: string;
    /**
     * The selected scene id that was selected last
     */
    selectedScene: string | null;
    /**
     * All the locations in the world with their current state
     */
    locations: Record<string, DEStatefulLocation>;
    /**
     * The connections between locations in the world
     */
    connections: Record<string, DEConnection>;
    /**
     * Scenes that set up the world, specially at the start of the simulation
     */
    scenes: Record<string, DEScene>;
    /**
     * The initial scenes that can be selected at the start of the simulation, id only
     */
    initialScenes: string[];
    /**
     * This is a template that describes the overall world lore and setting
     * it gets injected into various prompts to help ground the world simulation
     * it is also used by characters to understand the world they are in
     * and detect lies or inconsistencies
     */
    lore: DEStringTemplateCharOnlyAllowsNull | null;
    /**
     * Properties of the world that can be used for various purposes, eg. "world_age": 1000, "technology_level": "medieval", "has_magic": true, etc...
     */
    state: Record<string, any>;
    /**
     * Temporary properties to use during inference cycles, they do not persist
     */
    temp: Record<string, any>;
    /**
     * Arbitrary metadata about the world
     */
    metadata: Record<string, any>;
    /**
     * The clock and calendar system that this world uses
     * if not given it will use the standard gregorian calendar and 24-hour clock system, but you can specify your own clock and calendar system for the world
     */
    clockSystem: DEClockSystem | null;
}

declare interface DENarrationStyle {
    /**
     * A number from 0 to 1 that represents how often the world will narrate only instead
     * of making the character talk, this is a random
     * Default 0.2
     * 
     * This mostly affects narration as after dialogue narration always comes
     * 
     * A dialogue is guaranteed to appear unless the character has a mute vocabulary
     * this bias is not a perfect random roll
     * 
     * Keep it low, it actually causes a lot of narration
     * 
     * TODO what, make this better... we should be able to force a mute state
     */
    narrativeBias: number;
    /**
     * The minimum number of paragraphs to generate when narrating, either dialogue or narration
     */
    minParagraphs: number;
    /**
     * The maximum number of paragraphs to generate when narrating, either dialogue or narration
     */
    maxParagraphs: number;
    /**
     * A mumber from 0 to 1 that represents the likelihood of a dialogue to be "sound only" no text, just sounds
     * 
     * default 0.0
     */
    dialogueSoundOnlyBias?: number;
    /**
     * A number from 0 to 1 that represents the likelihood of a dialogue to contain narrative beats
     * 0 means no narrative beats ever appear, 1 means narrative beats always appear, and 0.5 means narrative beats appear half the time
     * 
     * default 0.5
     */
    dialogueNarrativeBeatsBias?: number;
    /**
     * Optional narrative effects to apply to the narration
     */
    narrativeEffects?: string[];

    /**
     * A second pass that controls how poetic, figurative, and ornate the displayed
     * narration and third-person dialogue beats are. Spoken lines and internal
     * thoughts retain their original wording. Each rewrite requires an inference call.
     *
     * - `auto` applies none or whatever lyricism is set in the world settings
     * - `none` skips the second pass.
     *   Example — “She looked beautiful.”
     * - `low` applies the medium style to each standalone narration paragraph with
     *   a 50% chance. Dialogue beats keep their original wording.
     * - `medium` rewrites every standalone narration paragraph. Each dialogue beat
     *   has a 50% chance of being rewritten. It uses rhythmic prose, vivid imagery, and restrained
     *   figurative language or hyperbole.
     *   Example — “She was a flower opening at dusk, and all the room seemed to lean toward her light.”
     * - `high` rewrites every narration paragraph and dialogue beat using extravagant,
     *   florid prose, layered figures of speech, bold hyperbole, and sublime or mythic imagery.
     *   Example — “She was like the flower of the Great Colossus, a splendor before which
     *   the stars seemed pale and no mortal tongue could find a name.”
     *
     * @default "none"
     */
    lyricism?: "none" | "auto" | "low" | "medium" | "high";

    /**
     * Similar to narrative effects but these are applied at the lyrical step, for them to have an effect it needs to be set
     * to a value other than "none" in the lyricism property, otherwise they will have no effect
     */
    lyricalEffects?: string[];

    /**
     * Whether this narrative effect is contagious, this means that if a character is affected by this narrative effect, all
     * participants in the conversation will be affected by it too, and it will be applied to all their messages until the effect is removed
     * 
     * Keep it at 0 to disable contagion, 1 makes it contagious, and then they fight for dominance based on the highest contagion value
     * note that a narrative effect needs to be executed in a talk function to consider it to the next value, once a character leaves
     * the conversation, the effect is removed, or when they talk again, or if a value with higher contagion takes over
     * 
     * Contagion is recommended to be used in moments of high drama, where the drama of one character, say it having high lyricism because
     * it is trying to make a epic scene or speech, can affect the other characters so it is kept in the same tone and style
     */
    contagion: number;
}

/** What an observer can discern about an item, including access to its children. */
declare interface DEItemPerception {
    /** Includes items nested inside or on top of the observer's carried or worn items. */
    isItemCarriedOrWornByCharacter: boolean;
    canTellTheirExactDescription: boolean;
    canTellTheirVolume: boolean;
    canTellTheirWeight: boolean;
    canSeeContents: "YES" | "NO" | "NO_BECAUSE_CLOSED" | "NO_BECAUSE_BAD_VISION" | "NOT_A_CONTAINER";
    canSeeOntop: "YES" | "NO_BECAUSE_BAD_VISION";
    hasLowPerception: boolean;
    hasMediumPerception: boolean;
    hasHighPerception: boolean;
}

declare interface DECharacterPerception {
    canTellStates: boolean;
    canTellNakedness: boolean;
    canTellDetailsOfClothingOrCarriedItems: "YES" | "NO_BECAUSE_BAD_VISION";
    canTellOtherCarriedCharacters: "YES" | "NO_BECAUSE_BAD_VISION";
    canTellSpecies: boolean;
    canTellGender: boolean;
    canTellHeight: boolean;
    canTellWeight: boolean;
    hasLowPerception: boolean;
    hasMediumPerception: boolean;
    hasHighPerception: boolean;
    hasPerfectPerception: boolean;
    canTellActiveEmotions: boolean;
}

declare interface DEPerspectiveCharacter {
    type: "character";
    /** Memory retention of this sighting, using the same levels as items. */
    memory: DEPerspectiveMemory;
    /**
     * The primary emotion of the character, if it can be perceived
     */
    primaryEmotion: DEEmotionNames | null;
    /**
     * Metadata of the character that is in perspective at that moment in time, this includes all the character's attributes, states, and other properties
     */
    metadata: Record<string, any>;
    /**
     * Id of the character that is in perspective at that moment in time, this is used to identify the character in the world and to access its properties
     */
    characterId: string;
    /**
     * Name of the character as known by the perspective character at the time
     * complex form with nicknames and aliases, this is the most complete form of the character's name
     */
    nameComplex: string;
    /**
     * Name of the character as known by the perspective character at the time
     * simple form as how the character would usually refer to them
     */
    nameSimple: string;
    /**
     * Name of the character in the definite form
     * will be the same as characterName if the character is known by the perspective character at the time, otherwise it will be a generic name such as "the person" or "the stranger"
     */
    nameDefinite: string;
    /**
     * Name of the character in the indefinite form
     * will be the same as characterName if the character is known by the perspective character at the time, otherwise it will be a generic name such as "a person" or "a stranger"
     */
    nameIndefinite: string;
    /**
     * All the names of the character as known by the perspective character at the time, this includes nicknames, aliases, and other names that the character might be known by
     */
    allNames: Array<{ name: string, isNickname: boolean, assignedNotTold: boolean }>;
    /**
     * The perceived gender of the character as known by the perspective character at the time, this includes male, female, ambiguous, and unknown.
     * unknown is often due to bad perception
     */
    perceivedGender: "male" | "female" | "ambiguous" | "unknown";
    /**
     * The perceived sex of the character as known by the perspective character at the time, this includes male, female, intersex, and unknown.
     * unknown is often due to bad perception
     */
    perceivedSex: "male" | "female" | "intersex" | "none" | "unknown";
    /**
     * The pronouns of the character as known by the perspective character at the time, this includes object, male, female, ambiguous, and unknown.
     * unknown is often due to bad perception
     */
    pronouns: "object" | "male" | "female" | "ambiguous" | "unknown";
    /**
     * Family relation of the character as known by the perspective character at the time, this includes parent, sibling, child, spouse, etc.
     */
    familyRelation: DEFamilyRelation | null;
    /**
     * Whether the perspective character can tell the height of the other character at that moment in time, this is based on their perception
     */
    canTellHeight: boolean;
    /**
     * Whether the perspective character can tell the weight of the other character at that moment in time, this is based on their perception
     */
    canTellWeight: boolean;
    /**
     * Height of the other character in centimeters, as known by the perspective character at the time
     */
    heightCm: number;
    /**
     * Weight of the other character in kilograms, as known by the perspective character at the time
     */
    weightKg: number;
    /**
     * External description of the character as known by the perspective character at the time, this includes their appearance, clothing, and other relevant information if any
     * if their perception is not good enough, this will be a generic description of the character, such as "a person" or "a stranger"
     */
    externalDescription: string;
    /**
     * The external description of the character for the user, this is a simplified description that misses LLM specific instructions and is meant to be fed to the user
     * instead of the LLM, this is used to avoid giving the user too much information that the LLM might use to infer things about the world that the user should not be given
     * 
     * Initially created because characterExternalDescription contains the pronouns and perceived gender, but "user" does not track bonds and relationships and keeps
     * everything in the perceived state
     */
    externalDescriptionForUser: string;
    /**
     * Description of the character as seen or perceived by the perspective character at the time
     */
    placeAndPostureDescription: string;
    /**
     * Whether the character was percieved or right away seen as visible
     * self is always visible
     */
    perceptionForm: DEVisibility;
    /**
     * Whether the character can tell what the other character is wearing or carrying at that moment in time
     */
    canTellDetailsOfClothingOrCarriedItems: boolean;
    /**
     * Whether the clothing of the character is unclear to the perspective character at that moment in time
     * and if so, the reason
     */
    clothingIsUnclear: false | string;
    /**
     * Whether the items that the character is carrying are unclear to the perspective character at that moment in time
     * and if so, the reason
     */
    carriedItemsIsUnclear: false | string;
    /**
     * Whether the other characters that the character is carrying are unclear to the perspective character at that moment in time
     * and if so, the reason
     */
    otherCarriedCharactersIsUnclear: false | string;
    /**
     * Whether the character can tell other characters that the character is carrying at that moment in time
     */
    canTellOtherCarriedCharacters: boolean;
    /**
     * Items that the character is carrying at that moment in time, this includes all the items that the character has in their inventory, pockets, bags, etc.
     * This is a recursive structure that includes the items that are inside or on top of the items that the character is carrying, as well as the items that are being carried by other characters that are in perspective
     */
    carryingItems: Array<DEItemInPerspective>;
    /**
     * Items that the character is carrying at that moment in time but missing from the perspective character perception
     */
    missingCarryingItems: Array<DEItemInPerspective>;
    /**
     * Items that the character is wearing at that moment in time, this includes all the items that the character has on their body, such as clothing, armor, accessories, etc.
     */
    wearingItems: Array<DEItemInPerspective>;
    /**
     * Items that the character is wearing at that moment in time but missing from the perspective character perception
     */
    missingWearingItems: Array<DEItemInPerspective>;
    /**
     * Ids of other characters that the character is carrying at that moment in time, this includes all the characters that the character has in their inventory, pockets, bags, etc.
     */
    carryingOtherCharacters: string[];
    missingCarryingOtherCharacters: string[];
    /**
     * States that the character has at that moment in time, this includes all the states that the character has, such as health, mood, status effects, etc.
     */
    states: Array<DECharacterStateInPerspective>;

    hasSeenFor: DETimeDurationDescription;
    hasSeenSince: DETimeDescription;
    /** Total time in view across all known encounters, excluding time apart. */
    timeSpentTogetherTotal: DETimeDurationDescription;
    /** Earliest known sighting, preserved across subsequent encounters. */
    firstSeen: DETimeDescription;

    // taken from DEPerspectiveCharacterMemory, but optional because the character might not have seen this character yet before
    lastSeen: DETimeDescription | null;
    lastSeenDuration: DETimeDurationDescription | null;
    lastSeenLocationId: string | null;
    lastSeenLocationName: string | null;
    lastSeenWithCharacters: Array<{
        id: string;
        name: string;
    }> | null;
    lastSeenOtherRememberedLocations: Array<{
        memory: DEPerspectiveMemory;
        locationId: string;
        locationName: string;
        duration: DETimeDurationDescription;
        slotId?: string;
        slotName?: string;
    }> | null;

    isDead: boolean;

    /**
     * Relationship between our own character and this character
     */
    relationship: DEPerspectiveCharacterRelationship;

    /**
     * Outstanding information about the character that is in perspective at that moment in time, useful to inject in the prompt
     * as outstanding information
     */
    outstandingInfo: string[];
}

declare interface DEPerspectiveCharacterRelationship {
    bond: "foe" | "hostile" | "antagonistic" | "unfriendly" | "unpleasant" | "acquaintance" | "friend" | "goodFriend" | "closeFriend" | "bestFriend" | "strangerNeutral" | "strangerGood" | "strangerBad";
    romance: "noRomanticInterest" | "slightRomanticInterest" | "romanticInterest" | "strongRomanticInterest" | "deeplyInLove";
    stranger: boolean;
    /**
         * Title, normally the name of the other character, or however they know them, as well as the realionship, to use as title type
     */
    title: string;
    /**
     * The description of the relationship, the basic information that is retrieved based on
     * the bond definition template
     */
    overview: {
        title: string;
        info: string;
    };
    /**
     * Extra information that is calculated for the relationship
     */
    all: {
        title: string;
        info: string;
    };
    /**
     * An arbitrary number to determine how much attention this relationship calls to it
     */
    rank: number;
    /** Perceived and actual solo capabilities, relative power, and unarmed damage. */
    combatDynamics: string;
};

declare interface DEPerspectiveCharacterMemory {
    type: "character-memory";
    relationship: DEPerspectiveCharacterRelationship;
    /** Names currently known to the observer */
    allNames: DEPerspectiveCharacter['allNames'];
    /** Total time in view across all known encounters, excluding time apart. */
    timeSpentTogetherTotal: DETimeDurationDescription;
    /** Earliest known sighting, preserved across subsequent encounters. */
    firstSeen: DETimeDescription;
    /** Memory retention of this sighting, using the same levels as items. */
    memory: DEPerspectiveMemory;
    /**
     * Id of the character that is in perspective at that moment in time, this is used to identify the character in the world and to access its properties
     */
    characterId: string;
    /**
     * Name of the character as known by the perspective character at the time
     * complex form with nicknames and aliases, this is the most complete form of the character's name
     */
    nameComplex: string;
    /**
     * Name of the character as known by the perspective character at the time
     * simple form as how the character would usually refer to them
     */
    nameSimple: string;
    /**
     * Name of the character in the definite form
     * will be the same as characterName if the character is known by the perspective character at the time, otherwise it will be a generic name such as "the person" or "the stranger"
     */
    nameDefinite: string;
    /**
     * Name of the character in the indefinite form
     * will be the same as characterName if the character is known by the perspective character at the time, otherwise it will be a generic name such as "a person" or "a stranger"
     */
    nameIndefinite: string;
    /**
     * Whether the character was percieved or right away seen as visible
     * self is always visible
     */
    perceptionForm: "visible" | "perceived";
    /**
     * States that the character has at that moment in time, this includes all the states that the character has, such as health, mood, status effects, etc.
     */
    states: Array<DECharacterStateInPerspective>;
    /**
     * The slot id of the location if remembered
     */
    slotId: string | null;
    /**
     * The slot name of the location if remembered
     */
    slotName: string | null;
    /**
     * last time it was seen
     */
    lastSeen: DETimeDescription;
    carryingItems: Array<DEItemInPerspective>;
    wearingItems: Array<DEItemInPerspective>;
    carryingOtherCharacters: Array<string>;
    /**
     * For how long it was last seen
     */
    lastSeenDuration: DETimeDurationDescription;
    lastSeenLocationId: string;
    lastSeenLocationName: string;
    lastSeenWithCharacters: Array<{
        id: string;
        name: string;
    }>;
    lastSeenOtherRememberedLocations: Array<{
        memory: DEPerspectiveMemory;
        locationId: string;
        locationName: string;
        duration: DETimeDurationDescription;
        slotId?: string;
        slotName?: string;
    }>;
}

declare interface DECharacterStateInPerspective {
    /**
     * The state name of the state that is in perspective at that moment in time
     */
    stateName: string;
    /**
     * type of the state
     */
    type: "INTERNAL" | "INTENSITY_EXPRESSIVE" | "BINARY";
    /**
     * Whether this state is dominant and affecting the character behaviour at this moment in time
     */
    dominant: boolean;
    /**
     * The causes, in perspective, using narrative form
     */
    causes?: Array<string>;
    /**
     * For stateful states, the level of the state
     */
    level?: 0 | 1 | 2 | 3 | 4;
    /**
     * For stateful states, whether the state is relieving or not (going down in intensity)
     */
    relieving?: boolean;
}

declare interface DEItemInPerspective extends Omit<DEItem, "id"> {
    /**
     * The ids of all the items with the same specs
     */
    ids: Array<{
        id: string;
        parent: string | null;
    }>;
    /**
     * The amount of items with the same specs within a singular representative item
     */
    amount: number;
    /**
     * The name of the item in its plural form, considering their amount
     */
    nameInAmount: string;
    /**
     * List of items on top of this item, if any, that are in perspective at that moment in time
     */
    ontop: Array<DEItemInPerspective>;
    /**
     * Missing items that are supposed to be on top but the character in perspective cannot see them
     */
    missingOntop: Array<{ parent: string, item: DEItemInPerspective }>;
    /**
     * List of items contained in this item, if any, that are in perspective at that moment in time
     */
    containing: Array<DEItemInPerspective>;
    /**
     * Missing items that are supposed to be contained but the character in perspective cannot see them
     * 
     * check the reason of why it is unclear and why there might be something here
     */
    missingContaining: Array<{ parent: string, item: DEItemInPerspective }>;
    /**
     * List of characters that are in this item, if any, that are in perspective at that moment in time
     */
    containingCharacters: DECharacterPosition[];
    /**
     * Missing characters that are supposed to be contained but the character in perspective cannot see them
     * check the reason of why it is unclear and why there might be something here
     */
    missingContainingCharacters: Array<{ parent: string, character: DECharacterPosition }>;
    /**
     * List of characters that are on top of this item, if any, that are in perspective at that moment in time
     */
    ontopCharacters: DECharacterPosition[];
    /**
     * List on on top characters that are missing from the list, check the reason of why it is unclear and why there might
     * be something here
     */
    missingOntopCharacters: Array<{ parent: string, character: DECharacterPosition }>;
    /**
     * Whether the contents of this item can be seen by the character in perspective or not
     * this is specific canSeeContents is either true or false, if false the contentsIsUnclear will specify
     * why, but otherwise it can be said it can see the contents but unclear if contentsIsUnclear gives a reason
     * for example canSeeContents can be true, but contentsIsUnclear might say "they have bad vision and items might be missing"
     */
    canSeeContents: boolean;
    /**
     * Whether the contents of this item are clear of not, if not clear, a string describing why they are unclear
     */
    contentsIsUnclear: false | string;
    /**
     * Whether the items on top of this item can be seen by the character in perspective or not
     * this is specific canSeeOntop is either true or false, if false the ontopIsUnclear will specify
     * why, but otherwise it can be said it can see the items on top but unclear if ontopIsUnclear gives a reason
     * for example canSeeOntop can be true, but ontopIsUnclear might say "they have bad vision and items might be missing"
     */
    canSeeOntop: boolean;
    /**
     * Whether the items on top of this item are clear of not, if not clear, a string describing why they are unclear
     */
    ontopIsUnclear: false | string;
    canTellTheirVolume: boolean;
    canTellTheirWeight: boolean;

    /**
     * Memory storage of the item, this is used to rationalize how the character remembers the item
     * and is affected by their attention
     */
    memory: DEPerspectiveMemory;
    /**
     * Outstanding information about the item that is in perspective at that moment in time, useful to inject in the prompt
     * as outstanding information
     */
    outstandingInfo: string[];
}

declare interface DEPerspectiveMemory {
    /**
     * Level 0, the item is forgotten immediately, the character has no memory of it
     * Level 1, the item is remembered for five minutes
     * Level 2, the item is remembered for a day
     * Level 3, the item is remembered for a week
     * Level 4, the item is remembered for thirty days
     * Level 5, the item is never forgotten
     */
    level: 0 | 1 | 2 | 3 | 4 | 5;
    /** The unrounded memory score. */
    softLevel: number;
    /** Unix seconds at creation, used to determine memory retention. */
    createdTime: bigint;
}

/**
 * A location slot in perspective, including the items and characters that are in it, as well as the metadata of the slot
 */
declare interface DEPerspectiveLocationSlot {
    /**
     * the metadata of the location slot that is in perspective at that moment in time
     */
    slotMetadata: Record<string, any>;
    /**
     * the location slot ID of the location slot that is in perspective at that moment in time
     */
    slotId: string;
    /**
     * the location slot name of the location slot that is in perspective at that moment in time
     */
    slotName: string;
    /**
     * The items that are in the location slot at that moment in time
     */
    items: Array<DEItemInPerspective>;
    /**
     * Items missing from the location slot perspective by the character, this means the character cannot
     * see them and what the character is missing them
     */
    missingItems: Array<DEItemInPerspective>;
    /**
     * Whether the items on this slot (straight on) can be seen by the character in perspective or not
     * this is specific canSeeItems is either true or false, if false the itemListsAreUnclear will specify
     * why, but otherwise it can be said it can see the items on top but unclear if itemListsAreUnclear gives a reason
     * for example canSeeItems can be true, but itemListsAreUnclear might say "they have bad vision and items might be missing"
     */
    canSeeItems: boolean;
    /**
     * Whether the items in the location slot are clear of not, if not clear, a string describing why they are unclear
     */
    itemListsAreUnclear: false | string;
    /**
     * The characters that are in the location slot at that moment in time
     * whether they are clear or not, if not clear, a string describing why they are unclear
     * 
     * Note that this list does not include the character in perspective, use self to access it
     */
    characters: Array<string>;
    /**
     * Characters missing from the location slot perspective by the character, this means the character cannot
     * see them and what the character is missing
     */
    missingCharacters: Array<string>;
    /**
     * Whether the characters at the location slot can be seen by the character in perspective or not, if not, a string describing why they are unclear
     * this is specific canSeeCharacters is either true or false, if false the characterListsAreUnclear will specify
     * why, but otherwise it can be said it can see the characters but unclear if characterListsAreUnclear gives a reason
     * for example canSeeCharacters can be true, but characterListsAreUnclear might say "they have bad vision and characters might be missing"
     */
    canSeeCharacters: boolean;
    /**
     * Whether the characters in the location slot are clear of not, if not clear, a string describing why they are unclear
     */
    characterListsAreUnclear: false | string;
    /**
     * The description of the location slot in the rich format
     * that needs to use parseNarration
     */
    description: string;
}

declare interface DEPerspectiveLocationSlotMemory {
    /**
     * the location slot ID of the location slot that is in perspective at that moment in time
     */
    slotId: string;
    /**
     * the location slot name of the location slot that is in perspective at that moment in time
     */
    slotName: string;
    /**
     * The items that are in the location slot at that moment in time
     */
    items: Array<DEItemInPerspective>;
}

declare interface DEPerspectiveLocationMemory {
    /**
     * Memory of the location
     */
    memory: DEPerspectiveMemory;
    /**
     * The location ID of the location that is in perspective at that moment in time
     */
    locationId: string;
    /**
     * The location name 
     */
    locationName: string;
    /**
     * The memory of the location slot that is in perspective at that moment in time
     */
    slots: Array<DEPerspectiveLocationSlotMemory>;
    /**
     * Memory on when the character last was in the location
     */
    lastBeen: DETimeDescription;
    /**
     * Memory for how long the character was in the location
     */
    lastBeenForTime: DETimeDurationDescription;
    /**
     * Mirror of hasBeenTimesExact, but for memory, this is the exact number of times the character has been in the location
     * do not use this against character knowledge as it is "too accurate"
     */
    hasBeenTimesExact: number;
    /**
     * Mirror of hasBeenTimesEstimate, but for memory, this is the estimated number of times the character has been in the location
     * this is a rough estimate and should be used for character knowledge
     * as they remember it, it can be "some" or "many" if they don't remember the exact number
     */
    hasBeenTimesEstimate: number | "some" | "many";
}

/**
 * Location in perspective
 */
declare interface DEPerspectiveLocation {
    /**
     * Memory of the location
     */
    memory: DEPerspectiveMemory;
    /**
     * The metadata of the location that is in perspective at that moment in time
     */
    locationMetadata: Record<string, any>;
    /**
     * The location ID of the location that is in perspective at that moment in time
     */
    locationId: string;
    /**
     * The location name of the location that is in perspective at that moment in time
     */
    locationName: string;
    /**
     * The weather name of the location that is in perspective at that moment in time
     */
    weatherName: string;
    /**
     * The available slots in the location
     */
    slots: Array<DEPerspectiveLocationSlot>;
    /**
     * The description of the location in the rich format
     * that needs to use parseNarration
     */
    description: string;
    /**
     * Duration since the character has been in the locaation
     */
    hasBeenSince: DETimeDescription;
    /**
     * Duration for how long the character has been in the location
     */
    hasBeenFor: DETimeDurationDescription;
    /**
     * The exact number of times the character has been in the location
     * do not use this against character knowledge as it is "too accurate"
     */
    hasBeenTimesExact: number;
    /**
     * The estimated number of times the character has been in the location
     * this is a rough estimate and should be used for character knowledge
     * as they remember it, it can be "some" or "many" if they don't remember the exact number
     */
    hasBeenTimesEstimate: number | "some" | "many";
}

/**
 * For a given character, what they can perceive about the world around them at that moment in time
 * perspective is a snapshot of the world from the character's point of view, including their own state, the state of other characters, and the state of locations and items they can perceive
 * as they perceive them; one character's perspective is not necessarily the same as another's.
 */
declare interface DEPerspective {
    /**
     * Whether the game is over or not, this means the user
     * has reached an ending condition, eg. died, arrested, successful completion, etc...
     * whatever the world defines as game over conditions
     */
    gameOver: boolean;
    /**
     * The self character perspective, this is the perspective of the character that is in perspective at that moment in time
     * from their own point of view, including their own state, the state of other characters, and the state of locations and items they can perceive
     */
    self: DEPerspectiveCharacter;
    /**
     * The character ID of the character that is in perspective at that moment in time
     */
    ownId: string;
    /**
     * The character name of the character that is in perspective at that moment in time
     */
    ownName: string;
    /**
     * Definite form of the name, potentially starts with "the" if unknown, otherwise it will be the character name
     */
    ownNameDefinite: string;
    /**
     * Whether they know their own name or they are using an unknown label such as "unnamed person" to refer to themselves
     */
    ownNameIsUnknown: boolean;
    /**
     * Definite form of the name, potentially starts with "The" if unknown, otherwise it will be the character name
     */
    ownNameDefiniteCapitalized: string;
    /**
     * The character location ID of the character that is in perspective at that moment in time
     */
    ownLocationId: string;
    /**
     * The character location name of the character that is in perspective at that moment in time
     */
    ownLocationName: string;
    /**
     * The character location slot ID of the character that is in perspective at that moment in time
     */
    ownLocationSlotId: string;
    /**
     * The character location slot name of the character that is in perspective at that moment in time
     */
    ownLocationSlotName: string;
    /**
     * The current location of the character in perspective
     */
    ownLocation: DEPerspectiveLocation;
    /**
     * Array of remembered locations
     */
    rememberedLocations: DEPerspectiveLocationMemory[];
    /**
     * Array of remembered characters
     * this does not include visible or perceived perspectiveCharacters
     */
    rememberedCharacters: DEPerspectiveCharacterMemory[];
    /**
     * Characters in perspective that are available at the time
     * 
     * This includes non-visible characters
     */
    perspectiveCharacters: DEPerspectiveCharacter[];
    /**
     * Whether the character is perceiving the world blind or not
     */
    ownCharacterBlindness: "no" | "partial-good" | "partial-bad" | "full";
    /**
     * Social groups in perspective, does not include characters the perspective
     * cannot see
     */
    socialGroups: DESocialGroupInPerspective;
    /**
     * Social groups in objective perspective, this includes all the characters
     * including those that the character isn't aware of
     */
    objectiveSocialGroups: DEObjectiveSocialGroupsInPerspective;
    /**
     * The time when the perspective was taken
     */
    timeOfPerspective: DETimeDescription;
    formattedTimeOfPerspective: string;
    formattedDateOfPerspective: string;
    formattedDateTimeOfPerspective: string;
    formattedTimeOfTheDay: string;
    /**
     * Metadata of the world that is in perspective at that moment in time, this includes all the world's attributes, states, and other properties
     */
    worldMetadata: Record<string, any>;
    /**
     * Internal description of the character in perspective, this includes all the character's attributes, states, and other properties, but not their actions
     */
    internalDescription: Omit<DEInternalDescriptionOfCharacter, "actions">;
    externalDescription: string;
    externalDescriptionForUser: string;
    /**
     * Any changes between the last perspective and this one, this includes changes in the world, characters, locations, and items
     */
    changes: {
        /**
         * How much time difference between the previous perspective and this one
         */
        timeForwards: {
            /**
             * The time that has passed between the last perspective and this one, in a human readable format
             */
            time: DETimeDurationDescription;
            /**
             * A human readable description using the same <id:name> format as any of perspective, this is a narrative description
             * eg. "5 minutes passed"
             */
            description: string;
        };

        /**
         * Whether the character in perspective has "just" moved to a new location
         */
        atNewLocation: {
            /**
             * Whether we are actually at a new location compared to the last perspective
             */
            case: boolean;
            /**
             * Whether this is the first time the character in perspective has been at this location, if so, it will be true, otherwise false
             */
            firstTime: boolean;
            /**
             * The description, in narrative form, of the new location, this is a human readable description using the same <id:name> format as any of perspective
             * eg. "<id:char> is for the first time at <id:location>"
             */
            description: string;
        };
        /**
         * An array of characters id and name in perspective that the character in perspective has just started speaking with
         */
        justStartedSpeakingWith: Array<{
            /**
             * The character id of the character that the character in perspective has just started speaking with
             */
            id: string;
            /**
             * The character name of the character that the character in perspective has just started speaking with
             */
            name: string;
            /**
             * Whether this is the first time the character in perspective has spoken with this character, as in this is the first conversation ever
             * between the both of them, if so, it will be true, otherwise false
             */
            firstTimeMeeting: boolean;
            /**
             * The description, in narrative form, of the new conversation, this is a human readable description using the same <id:name> format as any of perspective
             * eg. "<id:char> just met <id:char> for the first time"
             */
            description: string;
        }>;
        /** The observer's newly acquired name, or null if no name was acquired. */
        ownNameChanged: string | null;
        /** Names the observer newly knows for perceived or remembered characters. */
        charactersLearnedNames: Array<{
            id: string;
            learnedName: string;
            isNickname: boolean;
            assignedNotTold: boolean;
        }>;
        /**
         * An array of items that moved on their own, this includes items that moved due to gravity, items that moved due to being pushed or pulled by other items, and items that moved due to being carried by other characters
         */
        itemsMoved: Array<{
            /**
             * The item ids of the items that were moved
             */
            itemIds: Array<string>;
            /**
             * The item names of the items that moved,
             * expected they would be the same, using formatItemCount
             */
            itemNames: string;
            /**
             * The description, in narrative form, of the item that moved, this is a human readable description using the same <id:name> format as any of perspective
             * eg. "<id,id,id:item> moved from <id:location> relative position to <id:location> relative position"
             * 
             * this can be complex, as it can include multiple items that moved together, and can include the relative positions of the items before and after the move
             */
            description: string;
        }>;
        /**
         * An array of items that were dropped by characters, this includes items that were dropped by the character in perspective and items that were dropped by other characters
         */
        itemsDroppedByCharacters: Array<{
            /**
             * The item ids of the items that were dropped
             */
            itemIds: Array<string>;
            /**
             * The item names of the items that moved,
             * expected they would be the same, using formatItemCount
             */
            itemNames: string;
            /**
             * The character id of the character that dropped the item
             */
            byCharacterId: string;
            /**
             * The character name of the character that dropped the item
             */
            byCharacterName: string;
            /**
             * The description, in narrative form, of the item that was dropped, this is a human readable description using the same <id:name> format as any of perspective
             * eg. "<id:char> dropped <id:item> at <id:location>"
             */
            description: string;
        }>;
        /**
         * An array of items that were picked up by characters, this includes items that were picked up by the character in perspective and items that were picked up by other characters
         */
        itemsPickedUpByCharacters: Array<{
            itemIds: Array<string>;
            itemNames: string;
            wearing: boolean;
            description: string;
            byCharacterId: string;
            byCharacterName: string;
        }>;

        /**
         * An array of characters that arrived at the location, this includes characters that arrived by walking, running, teleporting, or any other means
         */
        charactersArrived: Array<{
            characterId: string;
            characterName: string;
            description: string;
        }>;

        /**
         * An array of characters that left the location, this includes characters that left by walking, running, teleporting, or any other means
         */
        charactersLeft: Array<{
            characterId: string;
            characterName: string;
            description: string;
        }>;

        /**
         * An array of characters that moved to a different slot in the location, this includes characters that moved by walking, running, teleporting, or any other means
         */
        charactersMoved: Array<{
            characterId: string;
            characterName: string;
            toSlotId: string;
            toSlotName: string;
            description: string;
        }>;
    }
}

declare interface DEObjectiveSocialGroupsInPerspective {
    /**
     * The characters that are in the same social group as the character in perspective, this includes all the characters that are in the same social group as the character in perspective, including the character in perspective themselves
     */
    soloCharacters: Array<string>;

    /**
     * The characters that are in the same social group as the character in perspective, this includes all the characters that are in the same social group as the character in perspective, excluding the character in perspective themselves
     * this list is guaranteed to be accurate and complete, as it is derived from the character's own perspective and knowledge of their social group
     */
    ownGroup: Array<string>;

    /**
     * Character in another social group that is not the same
     */
    otherGroups: Array<Array<string>>;
}

declare interface DESocialGroupsInPerspective extends DEObjectiveSocialGroupsInPerspective {
    /**
     * Whether the characters at the group slot can be seen by the character in perspective or not
     */
    canSeeCharacters: boolean;

    /**
     * Whether the characters in the groups slot are clear of not, if not clear, a string describing why they are unclear
     */
    characterListsAreUnclear: false | string;
}

declare interface DESurroundingCharacters {
    location: string | null;
    /**
     * Conversing with the character, in person
     */
    conversing: string[];
    /**
     * Conversing with the character, but remotely, through a communicator
     */
    remotelyConversing: string[];
    /**
     * Known to the character in perspective but not conversing with them
     */
    knownAndNonConversing: string[];
    /**
     * Bunch of strangers that are around the character in perspective, but not conversing with them
     */
    totalStrangersSurroundingAndNonConversing: string[];
    /**
     * Dead characters that are known
     */
    deadKnownSomewhatNonConversing: string[];
    /**
     * Dead characters that are known somewhat and are part
     * of the conversation (not really conversing, but part of the conversation)
     */
    deadKnownSomewhatConversing: string[];
    /**
     * Dead characters that are not known
     */
    deadTotalStrangers: string[];
}

declare interface DEInferenceToolBooleanParameter {
    type: "boolean";
    description: string;
}

declare interface DEInferenceToolStringParameter {
    type: "string";
    description: string;
    /** Allowed values. Omit to accept any string. */
    enum?: readonly string[];
}

declare interface DEInferenceToolNumberParameter {
    type: "number";
    description: string;
}

declare interface DEInferenceToolArrayParameter {
    type: "array";
    description: string;
    items: {
        type: "string" | "number" | "boolean";
    };
}

declare interface DEAddedConversationMessageResult {
    message: DEConversationMessage;
}

declare type DEInferenceToolParameter = DEInferenceToolBooleanParameter | DEInferenceToolStringParameter | DEInferenceToolNumberParameter | DEInferenceToolArrayParameter;

declare interface DEInferenceToolFunction {
    /**
     * Description of the function, use {{char}} to refer to the character in perspective
     */
    description: string;
    /**
     * Parameters of the function, use {{char}} to refer to the character in perspective
     * in any description
     */
    parameters: Record<string, DEInferenceToolParameter>;
    /**
     * required parameters of the function
     */
    requiredParameters: string[];
    /**
     * Function to call
     * @param args the arguments given to the function, the keys are the parameter names and the values are the parameter values
     * @returns the response to send to the model. Returning an object with interrupt set to true
     * yields an interrupted response and leaves the generator ready for the next question.
     * Story fragment generation rejects interruption.
     */
    fn: (args: Record<string, any>) => DEInferenceToolResult | Promise<DEInferenceToolResult>;
}

declare type DEInferenceToolResult = string | { response: string, interrupt: boolean };

declare interface DEInferenceTools {
    [fnName: string]: DEInferenceToolFunction;
};

declare interface DEInferenceResponse {
    /**
     * The text generated by the LLM, this is the main output of the inference
     */
    text: string;
    /**
     * The thoughts generated by the LLM, if any
     */
    thoughts: string[];
    /**
     * The warnings generated by the LLM, if any
     */
    warnings: string[];
    /**
     * Whether it was interrupted by a tool call
     */
    interrupted: boolean;
    /**
     * The accumulated tool calls
     */
    toolCalls: Array<{
        name: string;
        args: Record<string, any>;
        thoughts: string[];
        warnings: string[];
        response: string;
    }>;
}

declare type DEQuestionAgentGeneratorResponse = AsyncGenerator<DEInferenceResponse, void, {
    grammar?: string,
    contextInfo?: string,
    instructions?: string,
    nextQuestion: string,
    stopAfter: Array<string>,
    stopAt: Array<string>,
    maxParagraphs: number,
    maxCharacters: number,
    maxCharactersCutOnDot?: boolean,
    maxSafetyCharacters: number,
    newSession?: boolean,
    reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max",
} | null>;

declare interface DEUtils {
    engine: {
        informUpdate: () => void;
        getGregorianClockSystem: (amPm?: boolean) => DEClockSystem;
    },
    ai: {
        runQuestioningAgentOnCharacter: (
            system: string,
            character: DECompleteCharacterReference | string,
            options: {
                addStory: "none" | "objective" | "objective-no-perception-info" | "perception",
                includeExternalDescription?: boolean,
                includeInternalDescription?: boolean,
                includeLikesAndDislikes?: boolean,
                includeMore?: string[],
            }
        ) => Promise<DEQuestionAgentGeneratorResponse>;
    },
    id: {
        /**
         * Resolve a possibly malformed or swapped ID/name pair to an identifier
         * fragment. Direct character/location/slot matches return immediately.
         * Well-formed item ID/name pairs are trusted without searching items.
         * Recovery widens from local to nearby to distant scopes with fixed visit
         * limits, using names/aliases, partial names, and small spelling errors.
         * Always returns a fragment; unresolved inputs are preserved as an item.
         * Does not create IDs or modify entities; fills missing names when found.
         */
        findBestIdentifier(id: string, name: string, characterEmitterId: DECompleteCharacterReference | string | null): Promise<DEConversationMessageFragmentIdentifier>;
        characterIdGenerator(charName: string): string;
        locationIdGenerator(locationName: string): string;
    },
    items: {
        /** Resolve an item and observer by reference or ID, then evaluate item perception. */
        whatCanTheyMakeOfAnItem(item: DEItem | string, inPerspectiveOf: DECompleteCharacterReference | string): Promise<DEItemPerception>;
        /** Find an item anywhere in character inventories or location slots, including nested contents. */
        getItemById(itemId: string): Promise<DEItem | null>;
        /** Group direct contents by equality ignoring ids, returning the first item and count for each group. */
        getRepresentativeContents(item: DEItem | string): Promise<Array<{ item: DEItem; amount: number }>>;
        /** Group items directly on top by equality ignoring ids, returning the first item and count for each group. */
        getRepresentativeOntop(item: DEItem | string): Promise<Array<{ item: DEItem; amount: number }>>;
        /** Resolve item visibility using location, container access, personal awareness and sensory resolution.
         * Null/omitted perspective is an unrestricted narrator.
         */
        canSeeItem(item: DEItem | string, inPerspectiveOf?: DECompleteCharacterReference | string | null): Promise<DEVisibility>;
        newItem(definition: Omit<DEItem, "id">): Promise<DEItem>;
        /** Each call creates fresh, unplaced rows. Use the optional callback to populate each copy. */
        newClonableItemFactory(definition: () => Omit<DEItem, "id">, populate?: (item: DEItem) => Promise<void>): (amount: number) => Promise<DEItem[]>;
        /**
         * Recursively clones an item and its contents, providing a new item list with a new id and the specified amount
         * the new item will not contain any character references
         * @param item 
         * @param amount 
         */
        cloneItem(item: DEItem | string, amount: number): Promise<DEItem[]>;
        /**
         * Copies an item but not its contents, providing a new item list with new ids of the copied item and the specified amount
         * the contents will be empty and the new item will not contain any character references
         * @param item 
         * @param amount 
         */
        shallowCloneItem(item: DEItem | string, amount: number): Promise<DEItem[]>;
        /**
         * Gets the description of an item in the perspective of a character, this is useful for when you want to know what an item looks like, or what it contains, etc...
         * Worn/carried items, including nested contents and items on top, are identifiable through contact.
         */
        getDescriptionOfItem(item: DEItem | string, inPerspectiveOfCharacter: DECompleteCharacterReference | string): Promise<string>;
    },
    world: {
        /** Evaluate perception of a location or slot, including confidence in its item list. */
        whatCanTheyMakeOfALocation(locationOrSlot: DELocation | DELocationSlot | string, inPerspectiveOf: DECompleteCharacterReference | string): {
            cantSee: boolean;
            hasLowPerception: boolean;
            hasMediumPerception: boolean;
            hasHighPerception: boolean;
        };
        /** Find a location slot by its globally unique ID. */
        getLocationSlotById(slotId: string): DELocationSlot | null;
        getCharacterIdsAtLocationSlot(slot: DELocationSlot | string): Promise<string[]>;
        /** Group direct items by equality ignoring ids, returning the first item and count for each group. */
        getRepresentativeItemsAtLocationSlot(slot: DELocationSlot | string): Promise<Array<{ item: DEItem; amount: number }>>;
        newLocation(
            definition: Omit<DELocation, "id" | "scriptGivenId" | "slots">,
            slots: () => Array<Omit<DELocationSlot, "id">>,
            scriptGivenId?: string
        ): DELocation;
        newConnection(definition: DEConnection): DEConnection;
        defineGlobalInterest(interest: DECharacterInterest);

        /**
         * The list of all characters available in the world, including the user
         * @returns eg. [Arya, Thalon, Mira, Dorian, Luna, Kiro]
         */
        allWorldCharacters(): DECompleteCharacterReference[];
        /**
         * The list of all characters available in the world, excluding the user
         * @returns eg. [Arya, Thalon, Mira, Dorian, Luna, Kiro]
         */
        allWorldCharactersButUser(): DECompleteCharacterReference[];
        /**
         * The user character's effective location ID, or null when unplaced.
         */
        currentLocation(): Promise<string | null>;
        /**
         * Boolean indicating if the character is in a safe location at the current location
         * @returns true or false
         */
        currentLocationIsSafe(): Promise<boolean>;
        /**
         * The list of all characters available in the current location of the world, including the user
         * @returns eg. [Luna, Kiro]
         */
        allCharactersAtLocation(locationId: DELocation | string): Promise<DECompleteCharacterReference[]>;
        /**
         * Boolean indicating if the provided location is a safe location
         * @returns true or false
         */
        locationIsSafe(locationId: DELocation | string): boolean;
        /**
         * Gets the description of a location, this is useful for when you want to know what a location looks like, or what it contains, etc...
         * @param location Location reference or ID.
         */
        getDescriptionOfLocation(location: DELocation | string, inPerspectiveOf: DECompleteCharacterReference | string): Promise<string>;
        /** Describe a slot within a particular location, validating that it belongs there. */
        getDescriptionOfLocationSlot(location: DELocation | string, slot: DELocationSlot | string, inPerspectiveOf: DECompleteCharacterReference | string): Promise<string>;

        /**
         * Gets the common language of the world, this is useful for when you want to know what language the characters are speaking in the world
         * if a language is not shared by at least 70% of the characters in the world, it will return null, otherwise it will return the language that is shared by at least 70% of the characters in the world
         * you can modify the threshold by passing a number between 0 and 1, for example, if you want to know what language is shared by at least 50% of the characters in the world, you can pass 0.5 as the threshold
         */
        getCommonLanguage(threshold?: number): string | null;
    },
    characters: {
        /**
         * A new character, this will create a new character in the world with the provided definition, and optionally assign a scriptGivenId to it
         * by default the script given id will be the script path + the name of the character
         * 
         * If your script for some reason makes two characters with the same name, you can provide a scriptGivenId to differentiate them
         * 
         * You should still use engine.script + somethingElse to make sure the scriptGivenId is unique, otherwise you may have issues with character references add the script
         * path to ensure uniqueness, for example, if your script is "my_namespace/my_script" and you want to create a character named "John", you can use "my_namespace/my_script:John" as the scriptGivenId
         * normally this is automatic when you pass the script as it uses the name of the character to make this, but if you have two characters with the same name in the same script
         * you can do something like "my_namespace/my_script:John1" and "my_namespace/my_script:John2" to differentiate them
         * 
         * New characters start unplaced. World initialization assigns newly created
         * characters a random slot unless a script has already placed them.
         * @param definition
         * @param scriptGivenId
         */
        newCharacter(definition: Omit<DECompleteCharacterReference, "id" | "scriptGivenId">, scriptGivenId?: string): Promise<DECompleteCharacterReference>;
        newTrigger(character: string | DECompleteCharacterReference, trigger: DECharacterYesNoQuestion | DECharacterNumericQuestion | DECharacterTextQuestion): void;
        newTriggerInAllCharacters(trigger: DECharacterYesNoQuestion | DECharacterNumericQuestion | DECharacterTextQuestion): void;

        defineStateInAllCharacters(stateName: string, stateDefinition: DECharacterStateDefinition): DECharacterStateDefinition;
        /**
         * defines a state in a character, fails silently if the character is not found
         * @param character 
         * @param stateName 
         * @param stateDefinition 
         */
        defineStateInCharacter(character: string | DECompleteCharacterReference | null, stateName: string, stateDefinition: DECharacterStateDefinition): DECharacterStateDefinition | null;
        /**
         * Defines a bond between two characters, fails silently if either character is not found
         * @param char1 
         * @param towards 
         * @param bondDefinition 
         * @param options 
         */
        defineBond(char1: string | DECompleteCharacterReference | null, towards: string | DECompleteCharacterReference | null, bondDefinition: Omit<DEBond, "towards">, options?: { forceOverride: boolean }): DEBond | null;
        /**
         * Defines a mutual bond between two characters, fails silently if either character is not found
         * @param char1 
         * @param char2 
         * @param bondDefinition 
         */
        defineMutualBond(char1: string | DECompleteCharacterReference | null, char2: string | DECompleteCharacterReference | null, bondDefinition: Omit<DEBond, "towards">): [DEBond | null, DEBond | null];
        /**
         * Defines a family relation between two characters, fails silently if either character is not found
         * @param char1 
         * @param towards 
         * @param relation 
         */
        defineObjectiveFamilyRelation(char1: string | DECompleteCharacterReference | null, towards: string | DECompleteCharacterReference | null, relation: DEFamilyRelation): [DEFamilyTie | null, DEFamilyTie | null];

        /**
         * Creates a voice for a character that can be added to their voice description, this is useful to refer to how they talk, their tone, etc...
         * @param presetName 
         */
        createVoiceFromPreset(presetName: string): DEVoiceDescription;
        /**
         * Creates a voice for a character that can be added to their voice description, this is useful to refer to how they talk, their tone, etc...
         * 
         * This function does it from scratch, so you can customize the voice as you want, but it is more work than using a preset
         * @param voiceDescription 
         */
        createVoice(voiceDescription: DEVoiceDescription): DEVoiceDescription;
    },
    conversations: {
        getLastConversationAndMessageForCharacter(character: DECompleteCharacterReference | string): Promise<{ conversation: DEConversation | null, message: DEConversationMessage | null }>;
        getFirstConversationAndMessageForCharacter(character: DECompleteCharacterReference | string): Promise<{ conversation: DEConversation | null, message: DEConversationMessage | null }>;
        getPreviousConversationAndMessageForCharacter(character: DECompleteCharacterReference | string, conversation: DEConversation | string, message: string | DEConversationMessage): Promise<{ conversation: DEConversation | null, message: DEConversationMessage | null }>;
        getNextConversationAndMessageForCharacter(character: DECompleteCharacterReference | string, conversation: DEConversation | string, message: string | DEConversationMessage): Promise<{ conversation: DEConversation | null, message: DEConversationMessage | null }>;
        getConversation(conversationId: DEConversation | string): Promise<DEConversation | null>;
        getAllConversationsAtLocation(locationId: DELocation | string): Promise<{ conversations: DEConversation[], leftoverCharacters: string[], foundCharacters: string[] }>; // leftoverCharacters are characters that are at the location but not in any conversation
        addMessageToConversation(
            conversationId: DEConversation | string,
            message: Omit<DEConversationMessage, "id" | "startTime" | "duration" | "endTime" | "untimed" | "isProcessingSideEffects" | "perspectiveMessageByCharacterId" | "perspectiveByCharacterId">,
            options: {
                unsafeMode?: boolean;
                lyricism?: "auto" | "none" | "low" | "medium" | "high";
                lyricalEffects?: string[];
                delusionalCharacters?: {
                    effect?: "manual" | "auto-add";
                    characters?: Array<DECompleteCharacterReference | string>;
                };
            } = {},
        ): Promise<DEAddedConversationMessageResult>;
        addMessageIntoCharactersConversation(
            targetCharacterId: DECompleteCharacterReference | string,
            message: Omit<DEConversationMessage, "id" | "startTime" | "duration" | "endTime" | "untimed" | "isProcessingSideEffects" | "perspectiveMessageByCharacterId" | "perspectiveByCharacterId">,
            options?: {
                teleportParticipantsTo?: string | [string, string] | ((participant: DECompleteCharacterReference) => string | [string, string] | null);
                unsafeMode?: boolean;
                /**
                 * 1. Isolates the target character and the sender and separates them from their group, creating a new conversation group for them only
                 * 2. Joins the the sender to the target character's conversation group, if they have one, otherwise creates a new conversation group for them only
                 * 3. Merges the sender's conversation group with the target character's conversation group, if they have one, otherwise creates a new conversation group for them only
                 */
                isolation?: "isolate" | "join-target-group" | "merge-groups";
                /**
                 * The target character id is not real
                 */
                ghost?: boolean;
                messageCommunicator?: { type: "new" | "inherit" | "remove"; communicatorName?: string; communicatorItemId?: string; };
                lyricism?: "auto" | "none" | "low" | "medium" | "high";
                lyricalEffects?: string[];
                delusionalCharacters?: {
                    effect?: "manual" | "auto-add";
                    characters?: Array<DECompleteCharacterReference | string>;
                };
            }
        ): Promise<DEAddedConversationMessageResult>;
        /**
         * Broadcast a message, all characters at a given location (and beyond) will pick it up
         * 
         * The sender is not deemed a participant
         * 
         * @param message a function, modify what the message received is based on the distance
         * @param options.location the location to broadcast from
         * @param options.travelDistance the distance to broadcast, in meters or connections
         * @param options.travelDistanceType whether the distance is in meters or connections
         * @param options.lyricism whether to use lyricism in the message, auto will use it if the message is long enough, none will not use it, low will use it for short messages, medium will use it for medium messages, high will use it for all messages
         */
        broadcastMessage(
            message: (distance: number) => Omit<DEConversationMessage, "id" | "startTime" | "duration" | "endTime" | "untimed" | "isProcessingSideEffects">,
            options: {
                location: DELocation | string;
                travelDistance: number;
                travelDistanceType: "meters" | "connections";
                lyricism?: "auto" | "none" | "low" | "medium" | "high";
                lyricalEffects?: string[];
                delusionalCharacters?: {
                    effect?: "manual" | "auto-add";
                    characters?: Array<DECompleteCharacterReference | string>;
                },
            },
        ): Promise<Array<{ message: DEConversationMessage }>>;
        newConversation(conversation: Pick<DEConversation, "participants" | "communicators" | "pseudoConversation" | "pseudoConversationSummary">, options: { teleportParticipantsTo?: string | [string, string] | ((participant: DECompleteCharacterReference) => string | [string, string] | null), unsafeMode?: boolean } = {}): Promise<DEConversation>;
    },
    characterInfo: {
        getSurroundingCharacters(char: DECompleteCharacterReference | string, inPerspective: boolean): Promise<DESurroundingCharacters>;
        getPerspective(char: DECompleteCharacterReference | string, destroyedItemsIds?: string[]): Promise<DEPerspective>;
        getStoredPerspective(perspectiveId: string): Promise<DEPerspective | null>;
        /** Group directly carried items by equality ignoring ids, returning the first item and count for each group. */
        getRepresentativeCarrying(char: DECompleteCharacterReference | string): Promise<Array<{ item: DEItem; amount: number }>>;
        /** Group directly worn items by equality ignoring ids, returning the first item and count for each group. */
        getRepresentativeWearing(char: DECompleteCharacterReference | string): Promise<Array<{ item: DEItem; amount: number }>>;
        whatCanTheyMakeOfAnotherCharacter(char: DECompleteCharacterReference | string, inPerspectiveOf: DECompleteCharacterReference | string): Promise<DECharacterPerception>;
        /** Resolve character visibility using location, sensory resolution and awareness of conversation partners or carriers. */
        canSeeCharacter(char: DECompleteCharacterReference | string, inPerspectiveOf?: DECompleteCharacterReference | string | null): Promise<DEVisibility>;
        getInternalDescriptionOfCharacter(char: DECompleteCharacterReference | string, perspectiveCharacters: DEPerspectiveCharacter[], rememberedCharacters: DEPerspectiveCharacterMemory[]): Promise<DEInternalDescriptionOfCharacter>;
        getExternalDescriptionOfCharacter(char: DECompleteCharacterReference | string, inPerspectiveOf: DECompleteCharacterReference | string, onlyBasics?: boolean, hideCurrentPosture?: boolean): Promise<string>;
        getExternalDescriptionOfCharacterLocationSpecifics(char: DECompleteCharacterReference | string, inPerspectiveOf: DECompleteCharacterReference | string, hideCurrentPosture?: boolean, noName?: boolean): Promise<string>;

        isWithinAttractionGroupFor(option: "male" | "female" | "ambiguous", char1: string | DECompleteCharacterReference | null, potentialAttractiveChar2: string | DECompleteCharacterReference | null): boolean;

        isAloneWith(char1: string | DECompleteCharacterReference | null, char2: string | DECompleteCharacterReference | null): Promise<boolean>;
        isInPrivateLocation(char1: string | DECompleteCharacterReference | null): Promise<boolean>;
        isAroundFriendsOrBetter(char1: string | DECompleteCharacterReference | null, options: { exclude?: string | DECompleteCharacterReference | Array<string | DECompleteCharacterReference>, excludeFamily?: boolean }): Promise<boolean>;
        believesIsAroundFamily(char1: string | DECompleteCharacterReference | null, options: { exclude?: string | DECompleteCharacterReference | Array<string | DECompleteCharacterReference> }): Promise<boolean>;

        isTopNaked(char: string | DECompleteCharacterReference | null): Promise<boolean>;
        isBottomNaked(char: string | DECompleteCharacterReference | null): Promise<boolean>;

        /**
         * Get the currently carrying weight of the character
         * @returns eg. 70
         */
        getCarryWeight(char: string | DECompleteCharacterReference): Promise<number>;
        /**
         * Get the currently carrying volume of the character
         * @returns eg. 70
         */
        getCarryVolume(char: string | DECompleteCharacterReference): Promise<number>;
        /**
         * Get the power level of the specified character, a number that can be used to compare the strength of characters in a very general way
         * @returns eg. 50
         */
        getPowerLevel(char: string | DECompleteCharacterReference): number;
        /**
         * Get the tier of the specified character, representing their overall power level
         * @returns eg. human
         */
        getTier(char: string | DECompleteCharacterReference): string;
        /**
         * Get the numeric value of the specified character's tier, representing their power level within the tier
         * @returns eg. 85
         */
        getTierValue(char: string | DECompleteCharacterReference): number;
        /**
         * Boolean indicating if the character is dead
         * @returns true or false
         */
        isDead(char: string | DECompleteCharacterReference): boolean;
        /**
         * Boolean indicating if the character is the user
         * @returns true or false
         */
        isUser(char: string | DECompleteCharacterReference): boolean;

        /**
         * Boolean indicating if the character is gone forever (most likely dead)
         * @returns true or false
         */
        isGone(char: string | DECompleteCharacterReference): boolean;
        /**
         * Boolean indicating if the character is currently indoors
         * @returns true or false
         */
        isIndoors(char: string | DECompleteCharacterReference): Promise<boolean>;
        /**
         * Boolean indicating if the character is currently outdoors
         * @returns true or false
         */
        isOutdoors(char: string | DECompleteCharacterReference): Promise<boolean>;
        /**
         * Boolean indicating if the character has the specified item in their inventory
         * @returns true or false
         */
        hasItem(char: string | DECompleteCharacterReference, item: DEItem | string): Promise<boolean>;
        /**
         * String indicating the current posture of the character
         * @returns "standing" | "crawling" | "climbing" | "sitting" | "lying_down" | "crouching" | "kneeling" | "hanging" | "floating" | "flying" | "swimming"
         */
        getPosture(char: string | DECompleteCharacterReference): DEPosture;

        /**
         * Location ID of the observer's latest perceived or remembered sighting.
         * @returns eg. eldoria, shadowfen, or empty string if they have no idea
         */
        lastRemembersSeeing(povChar: string | DECompleteCharacterReference, char: string | DECompleteCharacterReference): Promise<string>;
        /**
         * Whether the observer has no current or remembered location for the character.
         * @returns true or false
         */
        hasNoIdeaWhereIs(povChar: string | DECompleteCharacterReference, char: string | DECompleteCharacterReference): Promise<boolean>;
    },
    bonds: {
        isAttractedTo(char1: string | DECompleteCharacterReference | null, potentialAttractiveChar2: string | DECompleteCharacterReference | null): boolean;
        isAttractedToWithLevel(char1: string | DECompleteCharacterReference | null, potentialAttractiveChar2: string | DECompleteCharacterReference | null): "slight" | "moderate" | "strong" | "none";
        isAttractedToWithLevelAsNumber(char1: string | DECompleteCharacterReference | null, potentialAttractiveChar2: string | DECompleteCharacterReference | null): number;
        isAttractedToWithReasoning(char1: string | DECompleteCharacterReference | null, potentialAttractiveChar2: string | DECompleteCharacterReference | null): { attracted: boolean, reasoning: string, level: "slight" | "moderate" | "strong" | "none" };

        /**
         * Boolean indicating if the character does not know the questioned character and does not have a bond with them
         * @returns true or false
         */
        doesNotKnow(char: string | DECompleteCharacterReference, towardsChar: string | DECompleteCharacterReference): boolean;
        /**
         * Boolean indicating if the character has a stranger relationship with the questioned character
         * @returns true or false
         */
        isStrangersWith(char: string | DECompleteCharacterReference, towardsChar: string | DECompleteCharacterReference): boolean;

        /**
         * Get the bond value of our character towards the questioned character
         */
        getBondTowards(char: string | DECompleteCharacterReference, towardsChar: string | DECompleteCharacterReference): DEBond;

        /**
         * Whether the bond has already been shifted this cycle
         */
        hasBondBeenShiftedThisCycle(char1: string | DECompleteCharacterReference | null, towards: string | DECompleteCharacterReference | null): boolean;
        /**
         * To be used during questions and triggers mostly
         */
        shiftBond(char1: string | DECompleteCharacterReference | null, towards: string | DECompleteCharacterReference | null, deltas: Partial<DEBondValue>, reason: string, skipReshift?: boolean): void;

        /**
         * Whether a bond was recently shifted within a certain time range for that reason
         * @param char1 
         * @param towards 
         * @param reason 
         * @param rangeInMinutes 
         */
        recentlyShiftedBondFor(
            char1: string | DECompleteCharacterReference | null,
            towards: string | DECompleteCharacterReference | null,
            reason: string,
            rangeInMinutes: number,
        ): boolean;

        /**
         * Undo and remove matching shifts on this directed bond.
         * A null reason matches every reason. A null range includes the entire history.
         * Otherwise match the trimmed, case-insensitive reason within the last rangeInMinutes
         * of game time (excluding the cutoff, including the present).
         */
        revokeAccumulatedShifts(
            char1: string | DECompleteCharacterReference | null,
            towards: string | DECompleteCharacterReference | null,
            reason: string | null,
            rangeInMinutes: number | null,
        ): void;

        /**
         * Within a conversation specifies if two characters have just started talking to each other, which can be used to trigger first impressions and initial reactions if
         * combined with strangers or whatnot, note that this doesn't mean that they haven't talked before only that within this conversation
         * or a previous existing they haven't talked yet to each other, for example if a new character comes into a conversation
         * @param char1 
         * @param char2 
         */
        justStartedTalkingToEachOther(char1: string | DECompleteCharacterReference | null, char2: string | DECompleteCharacterReference | null): Promise<boolean>;
    },
    states: {
        charHasState(character: string | DECompleteCharacterReference, stateName: string): boolean;
        charIsRelievingState(character: string | DECompleteCharacterReference, stateName: string): boolean;
        /**
         * Shifts the state of a character by a certain amount
         * To be used during questions and triggers mostly
         */
        shiftState(character: string | DECompleteCharacterReference | null, stateName: string, shift: number, cap: number | null, causes: DEStateCause[] | null): void;
        /**
         * Adds a cause to a character state, this is used to keep track of what caused a state to be applied
         */
        addCauseToState(character: string | DECompleteCharacterReference | null, stateName: string, cause: DEStateCause): void;
        /**
         * Removes a cause from a character state, this is used to keep track of what caused a state to be applied
         */
        removeCauseFromState(character: string | DECompleteCharacterReference | null, stateName: string, cause: DEStateCause): void;
        removeCausantFromState(character: string | DECompleteCharacterReference | null, stateName: string, causant: DECompleteCharacterReference | DEItem | string, causantType: "character" | "object"): void;

        /**
         * Get the list of active states for the current character
         * @returns eg. [ANGRY, TIRED, HAPPY]
         */
        getStates(char: DECompleteCharacterReference | string): string[];
        /**
         * Get the intensity of the specified active state for the current character, intensities are integer numbers from 0 to 4
         * @returns eg. 0, 1, 2, 3, 4
         */
        getStateIntensity(char: DECompleteCharacterReference | string, stateName: string): number;
        /**
         * Check if the current character has the specified active state
         * @returns eg. true or false
         */
        hasState(char: DECompleteCharacterReference | string, stateName: string): boolean;
        /**
         * Check if the current character has just activated the specified state in this interaction
         * @returns eg. true or false
         */
        stateHasJustActivated(char: DECompleteCharacterReference | string, stateName: string): boolean;
    },
    triggersAndAccumulators: {
        /**
         * To be used during questions and triggers mostly
         * 
         * Will trigger that action once the character is to talk
         * 
         * @param {action} action The action to trigger
         * @param {characterId} characterId The character to trigger the action for, the character id must be
         * part of the active conversation that is currently executing when the triggers were called or otherwise
         * it will merely be ignored
         */
        triggerActionNext(character: string | DECompleteCharacterReference, action: DEActionPromptInjection<DEStringTemplateCharOnlyForAction>): void;
        triggerObjective(character: string | DECompleteCharacterReference, objective: DECharacterObjective<DEStringTemplateCharOnly>): void;
        triggerObjectiveTowardsOther(character: string | DECompleteCharacterReference, towardsCharacter: string | DECompleteCharacterReference, objective: DECharacterObjective<DEStringTemplateCharAndOther>): void;
        accumulateInCharacter(character: string | DECompleteCharacterReference, accumulatorName: string, amount: number): number;
        getAccumulatedValueInCharacter(character: string | DECompleteCharacterReference, accumulatorName: string): number;
    };
    templates: {
        /**
         * Formats a list with commas and 'and', do not use this for formatting causants use formatCommaList
         * @returns eg. Arya, Thalon, and Mira
         */
        formatAnd(list: string[]): string;
        /**
         * Formats a list with commas only, do not use this for formatting causants use formatCommaList
         * @returns eg. Arya, Thalon, Mira
         */
        formatCommaList(list: string[]): string;
        /**
         * Formats a list with commas and 'or'
         * @returns eg. Arya, Thalon, or Mira
         */
        formatOr(list: string[]): string;
        /**
         * Formats the object pronoun for a list of characters or a single character
         * @returns eg. are, is
         */
        formatVerbToBe(chars: Array<DECompleteCharacterReference | string>, inPerspectiveOf?: DECompleteCharacterReference | string | null): string;
        /**
         * Formats the plural or singular form based on the list of characters or a single character or a number
         * @returns eg. sword, swords
         */
        formatPluralOrSingular(charsOrNumber: Array<DECompleteCharacterReference | string> | number, plural: string, singular: string): string;
        /**
         * Formats the object pronoun for a list of characters or a single character
         * @returns eg. him, her, them
         */
        formatObjectPronoun(chars: Array<DECompleteCharacterReference | string>, inPerspectiveOf?: DECompleteCharacterReference | string | null, options?: { capitalize?: boolean, justObjectPronoun?: boolean }): string;
        /**
         * Formats the possessive pronoun for a list of characters or a single character
         * @returns eg. his, her, their
         */
        formatPossessive(chars: Array<DECompleteCharacterReference | string>, inPerspectiveOf?: DECompleteCharacterReference | string | null, options?: { capitalize?: boolean, justPossessive?: boolean }): string;
        /**
         * Formats the reflexive pronoun for a list of characters or a single character
         * @returns eg. himself, herself, themself
         */
        formatReflexive(chars: Array<DECompleteCharacterReference | string>, inPerspectiveOf?: DECompleteCharacterReference | string | null, options?: { capitalize?: boolean, justReflexive?: boolean }): string;
        /**
         * Formats the pronoun for a list of characters or a single character
         * @returns eg. he, she, they
         */
        formatPronoun(chars: Array<DECompleteCharacterReference | string>, inPerspectiveOf?: DECompleteCharacterReference | string | null, options?: { capitalize?: boolean, justPronoun?: boolean }): string;
        /**
         * Formats the ownership pronoun for a list of characters or a single character
         * @returns eg. his, hers, theirs
         */
        formatOwnershipPronoun(chars: Array<DECompleteCharacterReference | string>, inPerspectiveOf?: DECompleteCharacterReference | string | null, options?: { capitalize?: boolean, justPronoun?: boolean }): string;
        /**
         * Formats the name of a character
         * @param char The character whose name is to be formatted
         * @param inPerspectiveOf The character from whose perspective the name should be formatted, if not provided, it will be formatted in the perspective of the story master (knows everyone's name)
         * @param options The options for formatting the name, including the type of article to use (default, indefinite, definite)
         * @returns The formatted name of the character
         */
        formatCharacterName(
            char: DECompleteCharacterReference | string,
            inPerspectiveOf?: DECompleteCharacterReference | string | null,
            options?: {
                type?: "default" | "indefinite" | "definite"
                capitalize?: boolean,
                justName?: boolean,
            }
        ): string;
        /**
         * Worn/carried items, including nested contents and items on top, retain their proper name through contact.
         * @param item the item to format
         * @param inPerspectiveOf Observer; null/omitted preserves unrestricted naming. Unresolved items get a generic, ID-stable label.
         * @param options Article type (default, definite), capitalization, and justName to return plain text instead of an identifier marker. The default article depends on item uniqueness.
         * @returns the formatted name of the item
         */
        formatItemName(item: DEItem | string, inPerspectiveOf?: DECompleteCharacterReference | string | null, options?: { type?: "default" | "definite" | "plain", capitalize?: boolean, justName?: boolean, amount?: number, alwaysVisible?: boolean }): Promise<string>;
        /**
         * Formats a location reference or ID as an identifier marker, or plain text with justName.
         * @param inPerspectiveOf Reserved for future perspective-dependent naming; currently ignored.
         */
        formatLocationName(
            location: DELocation | string,
            inPerspectiveOf?: DECompleteCharacterReference | string | null,
            options?: { type?: "default" | "indefinite" | "definite", capitalize?: boolean, justName?: boolean }
        ): string;
        /**
         * Formats a location slot reference or ID as an identifier marker, or plain text with justName.
         * @param inPerspectiveOf Reserved for future perspective-dependent naming; currently ignored.
         */
        formatLocationSlotName(
            slot: DELocationSlot | string,
            inPerspectiveOf?: DECompleteCharacterReference | string | null,
            options?: { type?: "default" | "indefinite" | "definite", capitalize?: boolean, justName?: boolean }
        ): string;
    };

    grammar: {
        /** Match one choice from the list, ignoring ASCII letter case. */
        createGrammarFromList(list: string[]): string;
        /** Match a comma-separated list of choices, with up to five entries by default. */
        createGrammarListFromList(list: string[], limit?: number): string;
        /** Split a comma-separated response, trim entries, and remove empty and duplicate entries. */
        parseListFromGrammarResponse(response: string): string[];
        yesNoGrammar(): string;
        /** Match one or more decimal digits. */
        numberGrammar(): string;
        /** Check whether the answer contains "yes", ignoring case. */
        isYes(answer: string): boolean;
    };

    narrationAndDialogue: {
        /**
         * Uses the embedder to check if a story fragment matches a provided theme, returning the list of themes given and their confidence level
         * 
         * A theme is generic, because embedding models do not catch details
         * 
         * This function is much cheaper than using the NLI, but it is less precise.
         * 
         * For example good themes can be
         * 
         * "someone feeling sad"
         * "a kiss taking place"
         * "a character being angry"
         * 
         * etc... but bad themes can be
         * 
         * "<character-1:Arya> is sad"
         * "<character-1:Thalon> kisses <character-2:Mira>"
         * "<character-1:Luna> is angry at <character-2:Kiro>"
         * 
         * For precise matching use the NLI, such as storyFragmentEntailsStatement or storyFragmentContradictsStatement
         * 
         * @param fragment 
         * @param themes 
         * @param options 
         */
        storyFragmentMatchesTheme(fragment: DEStoryFragment, themes: string[], options: DEStoryFragmentMatchOptions): Promise<DEStoryFragmentMatchResult<"theme">>;

        /**
         * Uses the NLI Classifier to check if a story fragment entails a provided statement, returning the list of statements given and their confidence level
         * 
         * A statement is precise, because NLI models catch details
         * 
         * For example good statements can be
         * 
         * "<character-1:Arya> is sad"
         * "<character-1:Thalon> kisses <character-2:Mira>"
         * "<character-1:Luna> is angry at <character-2:Kiro>"
         * 
         * Each evaluated statement receives its maximum confidence across the fragment claims.
         * 
         * @param fragment 
         * @param statements 
         * @param options 
         */
        storyFragmentEntailsStatement(fragment: DEStoryFragment, statements: string[], options: DEStoryFragmentMatchOptions): Promise<DEStoryFragmentMatchResult<"statement">>;

        /**
         * Uses the NLI Classifier to check if a story fragment contradicts a provided statement, returning the list of statements given and their confidence level
         *
         * A statement is precise, because NLI models catch details
         * For example good statements can be
         *
         * "The earth is round"
         * "<character-1:Arya> is happy"
         * "There is only one sun in the sky"
         * "Magic is not real"
         *
         * Each evaluated statement receives its maximum confidence across the fragment claims.
         *
         * @param fragment
         * @param statements
         * @param options
         */
        storyFragmentContradictsStatement(fragment: DEStoryFragment, statements: string[], options: DEStoryFragmentMatchOptions): Promise<DEStoryFragmentMatchResult<"statement">>;

        /**
         * Check whether two narration fragments are equivalent, meaning they convey the same information
         * ignoring the ids of the things referenced eg.
         * 
         * "<character-1:The Stranger> is random person in the corner"
         * "<character-2:The Stranger> is random person in the corner"
         * 
         * are equivalent because they convey the same information, even though the ids are different
         * 
         * @param left 
         * @param right 
         */
        isEquivalentNarration(left: DEConversationMessageNarrationFragment[], right: DEConversationMessageNarrationFragment[]): boolean;

        /**
         * Parses a raw narration message into structured narration fragments,
         * resolving embedded entity identifiers (<identifier:name> markers) in the
         * perspective of the given emitter/perspective character.
         * @param message The raw narration message to parse.
         * @param emitterAndPerspectiveCharacter The character (or id) that both emits and perceives this narration. Pass null for an omniscient/neutral perspective.
         */
        parseNarration(
            message: string,
            emitterAndPerspectiveCharacter: DECompleteCharacterReference | string | null,
        ): Promise<Array<DEConversationMessageNarrationFragment>>;

        /**
         * Converts a raw narration back into text
         * @param messages 
         */
        renderNarration(
            messages: Array<DEConversationMessageNarrationFragment>,
        ): string;

        /**
         * Parses a raw dialogue line (the character name must NOT be included) into
         * structured dialogue fragments. Spoken words are the default; asterisks toggle
         * into embedded narration beats and [..] delimit voice/sound tags. Embedded
         * entity identifiers are resolved in the perspective of the given character.
         * @param message The raw dialogue line to parse.
         * @param emitterAndPerspectiveCharacter The character (or id) that both emits and perceives this dialogue. Pass null for an omniscient/neutral perspective.
         */
        parseDialogue(
            message: string,
            emitterAndPerspectiveCharacter: DECompleteCharacterReference | string | null,
        ): Promise<Array<DEConversationMessageDialogueFragment>>;

        /**
         * Converts a raw dialogue back into text
         * @param messages 
         */
        renderDialogue(
            messages: Array<DEConversationMessageDialogueFragment>,
        ): string;
    };

    ramdom: {
        /**
         * Generates a random seed integer from a string input for this specific character, the range will be from 0 to optionsNumber - 1, useful for creating random character traits for instantiable characters that will get a random name
         * @returns integer
         */
        getRandomSeedFromString(optionsNumber: number, inputString: string): number;
        /**
         * Generates a random seed based on the current world time, the range will be from 0 to optionsNumber - 1, useful for creating random events that change over time
         * @returns integer
         */
        getRandomSeedFromTime(optionsNumber: number): number;
        /**
         * Provides one of the random options by using the time as the seed
         * @returns string
         */
        getRandomOption(options: string[]): string;
        /**
         * Provides one of the random options by using the character name and time as the seed, useful for generating consistent random choices per character that change over time
         * @returns string
         */
        getRandomOptionFixedCharacter(char: DECompleteCharacterReference | string, options: string[]): string;
    },
}

declare interface DEWorldRule {
    /**
     * Description of the rule being enforced
     * eg. "Magic does not exist in this world, so {{char}} cannot use magic."
     * 
     * if you get a null, it is the story master asking for it, so you should write
     * a mere generic
     * eg. "Magic does not exist in this world, so no one can use magic."
     */
    rule: DEStringTemplateCharOnlyAllowsNull;
}

declare interface DEMemoryBlock {
    id: string;
}

declare interface DEInternalDescriptionOfCharacterActiveState {
    /**
     * The calculated dominance value of the state, which determines its influence on the character's behavior and narrative.
     */
    calculatedDominance: number;
    /**
     * The text to be injected that refers to the state, if it passed the dominance threshold or ignores it with ignoreDominanceForStateInjectionAndAlwaysInject, otherwise null
     */
    injection: string | null;
    /**
     * Human-readable labels for the active state (e.g. "Very Hungry"), filtered by dominance.
     * only dominant ones or those that ignore dominance are included here
     * 
     * Only if the state is dominant or ignores dominance with ignoreDominanceForStateInjectionAndAlwaysInject, otherwise null
     */
    expressive: string | null;
    /**
     * The state information about the applying state, including its definition and any relevant metadata.
     */
    applyingState: DEApplyingState;
    /**
     * The definition of the character state, including its properties and effects.
     */
    stateInfo: DECharacterStateDefinition;
    /**
     * The action prompt injection associated with this state, if it passed the dominance threshold or ignores it with ignoreDominanceForActionPromptInjectionAndAlwaysInject, otherwise null
     */
    actions: DEActionPromptInjection<DEStringTemplateCharAndCausesForAction>[] | null;
}

declare interface DEInternalDescriptionOfCharacter {
    /**
     * The general description of the character that is given by general
     * Plus any active states that are dominant or ignore dominance with ignoreDominanceForGeneralCharacterDescriptionAndAlwaysInject injections
     * Plus any active bond general injection
     */
    general: string;
    /**
     * The biography of the character that is ever updating
     */
    bio: string;

    /** Active states, all of them, unfiltered */
    activeStates: Array<DEInternalDescriptionOfCharacterActiveState>;

    /**
     * The highest dominance value among all currently active states.
     */
    stateDominance: number;

    /**
     * Includes perceived characters and memories with an always-relevant primary or secondary bond.
     * Equivalent template descriptions share a summary, ranked by the strongest member's
     * absolute primary bond plus secondary bond.
     *
     * These relevant relationships likely should appear in the character's sysprompt as a baseline
     */
    relevantRelationshipsSummary: Array<{
        /**
         * the ids covered
         */
        ids: string[];
        /**
         * The title
         */
        title: string;
        /**
         * The summary of the relationship
         */
        summary: string;
    }>;

    /**
     * Action prompt injections from the character's base definition
     */
    actions: DEActionPromptInjection<DEStringTemplateCharOnlyForAction>[];

    /**
     * Resolved display strings for each of the character's likes.
     */
    likes: string[];
    /**
     * Resolved display strings for each of the character's dislikes.
     */
    dislikes: string[];
}

declare interface DEObject {
    user: string;
    party: string[];
    lyricismAppliesTo: "user" | "party";
    characters: {
        [charId: string]: DECompleteCharacterReference;
    };
    bonds: {
        [charId: string]: DEBondDescription;
    };
    worldNames: DENamePool;
    /**
     * The state of each character in the world, including their history and current states
     */
    stateFor: {
        [charId: string]: DEStateForCharacter;
    };
    /**
     * Stability of the simulation, a number from 0 to 1 representing how stable the world is
     * usually should be 1 unless you want madness to happen
     * 
     * TODO implement unstability effects
     */
    stability: number;
    world: DEWorld;
    /**
     * A list of important events that have happened in the world
     * subject to rumors, depending who got to be aware of it
     * // TODO
     */
    importantEvents: Record<string, DEImportantEvent>;
    /**
     * The initial time when the world was created
     */
    initialTime: DETimeDescription;
    /**
     * The current time in the world
     */
    currentTime: DETimeDescription;
    /**
     * The narration style of the world
     */
    narrationStyle: DENarrationStyle;

    /**
     * A narration style that was last contagied during conversation
     * to another character
     */
    lastContagiedNarrationStyle: {
        byCharacterId: string;
        narrationStyle: DENarrationStyle;
    } | null;

    /**
     * The rules that govern the world simulation
     * these are used to guide the world simulation LLM reasoning
     * and help it make decisions about what happens in the world
     */
    worldRules: Record<string, DEWorldRule>;
    /**
     * Arbitrary internal state that is used internally by the engine
     * and not meant to be used by the world scripts, these are for internal bookkeeping and optimizations, they can be used for whatever the engine needs, but they should not be used by the world scripts as they may change or be removed without warning
     */
    internalState: Record<string, any>;
    /**
     * Arbitrary state of the world that can be used for various purposes, eg. "world_age": 1000, "technology_level": "medieval", "has_magic": true, etc...
     */
    state: Record<string, any>;
    /**
     * List of interests that characters can have
     */
    interests: Record<string, DECharacterInterest>;
    /** Item IDs are allocated by the database. */
    counters: {
        characters: number;
        locationId: {
            [locationName: string]: number;
        };
    };
    /**
     * Instruct gives the player control of speech and actions. Suggest lets the character consider player input in their inner monologue.
     */
    playMode: "instruct" | "suggest";

    /**
     * Storymaster mode enables the following in the engine
     * 1. user can read all the thoughts and internal dialogue of the characters
     * 2. user perception is beyond perfect, they can see everything and know everything about the world
     * 3. user can see all the states of the characters, including their internal states and hidden states
     * 4. all of disembodied perks
     * 
     * Disembodied mode enables the following in the engine
     * 1. Taking over other characters and taking their bodies, leaving the previous body behind to continue by itself
     */
    userMode: "standard" | "storymaster" | "disembodied";


    /**
     * Utility functions for common operations
     */
    utils: DEUtils;
    /**
     * The database of historic information for historic usage
     */
    database: DEDatabase;
}

/** A participant's recorded location, with the conversation that makes it potentially known. */
declare type DEConversationLocationMatch = DEConversation["locations"][string] & {
    conversationId: string;
    participantId: string;
};

declare interface DETransactionFns {
    newTransaction(): Promise<void>;
    commitTransaction(): Promise<void>;
    rollbackTransaction(): Promise<void>;
    hasActiveTransaction(): boolean;
}

declare interface DEDatabaseConversationFns {
    getConversation(conversationId: string): Promise<DEConversation | null>;
    /**
     * Search every participant's recorded location/slot names in charId's conversations.
     * Partial matching ignores case, accents, punctuation and spacing; empty searches return [].
     * Newest first, one row per conversation and participant, retaining repeated locations.
     */
    getPossibleLocationsCharKnowsAlikeTo(charId: string, locationOrSlotName: string): Promise<DEConversationLocationMatch[]>;
    getConversationMessage(messageId: string): Promise<DEConversationMessage | null>;
    newConversation(conversation: Omit<DEConversation, "id">): Promise<DEConversation | null>;
    newConversationMessage(conversationId: string, message: Omit<DEConversationMessage, "id" | "isProcessingSideEffects">): Promise<DEConversationMessage | null>;
    /** Update supplied fields without changing the conversation's ID or messages. */
    updateConversation(conversationId: string, conversation: Partial<Omit<DEConversation, "id" | "messages">>): Promise<DEConversation | null>;
    /** Update supplied fields without changing the message's ID or insertion order. */
    updateConversationMessage(messageId: string, message: Partial<Omit<DEConversationMessage, "id">>): Promise<DEConversationMessage | null>;
    /** Finalize timing for all untimed messages, including completed messages; requires an active transaction. */
    timeUntimedConversationMessages(time: DETimeDescription): Promise<void>;
}

declare type DELocationAndLocationSlot =
    | { location: string, locationSlot: string }
    | { location: null, locationSlot: null };

declare type DECharacterPosition = { id: string, relativePosition: string | null };
declare type DEItemOccupant = DECharacterPosition & { parentId: string, relation: "containing" | "ontop" };

declare type DECharacterPlacement =
    | { relation: "unplaced" }
    | { relation: "slot", locationId: string, slotId: string }
    | { relation: "carrying", charId: string, relativePosition: string | null }
    | { relation: "containing" | "ontop", parentId: string, relativePosition: string | null };

/** Character placement operations require the current transaction. Location queries follow every parent. */
declare interface DEDatabaseCharacterFns {
    /** Read the immediate parent, including relative position when attached. */
    getCharacterPlacement(characterId: string): Promise<DECharacterPlacement | null>;
    /** Follow item and carrier parents to the effective slot. Unplaced trees resolve to two nulls. */
    getCharacterLocationAndLocationSlot(characterId: string): Promise<DELocationAndLocationSlot>;
    /** Includes characters in or on items and characters being carried. */
    getAllCharactersAtLocation(locationId: string): Promise<string[]>;
    /** All characters whose parent chain ends at this location and slot. */
    getAllCharactersAtLocationSlot(locationId: string, slotId: string): Promise<string[]>;
    /** Only unplaced roots. Their descendants stay attached. */
    getUnplacedCharacters(): Promise<string[]>;
    getCharactersInside(itemId: string): Promise<DECharacterPosition[]>;
    getCharactersOnTop(itemId: string): Promise<DECharacterPosition[]>;
    getCharactersCarriedByCharacter(characterId: string): Promise<DECharacterPosition[]>;
    /** Batch direct occupants for a set of items. */
    getCharactersOnItems(itemIds: string[]): Promise<DEItemOccupant[]>;
    moveCharacterInsideItem(characterId: string, itemId: string, relativePosition?: string | null): Promise<void>;
    moveCharacterOnTopOfItem(characterId: string, itemId: string, relativePosition?: string | null): Promise<void>;
    moveCharacterCarriedByCharacter(characterId: string, carrierId: string, relativePosition?: string | null): Promise<void>;
    moveCharacterToLocationSlot(characterId: string, locationId: string, slotId: string): Promise<void>;
    moveCharacterToUnplaced(characterId: string): Promise<void>;
}

/** A step from the outermost placement toward an item. */
declare type DEItemPlacement =
    | { relation: "unplaced" }
    | { relation: "slot", locationId: string, slotId: string }
    | { relation: "carrying" | "wearing", charId: string }
    | { relation: "containing" | "ontop", parentId: string };

/**
 * All operations require the current engine transaction. Reads return detached
 * records. Location queries include descendants. Parent queries return direct children.
 * Moves preserve descendants and reject cycles.
 */
declare interface DEDatabaseItemFns {
    /** Allocate an ID and insert an unplaced item. */
    newItem(item: Omit<DEItem, "id">): Promise<DEItem>;
    /** Outermost item first, including the requested item. Empty for unknown IDs. */
    getItemPath(itemId: string): Promise<Array<{ item: DEItem, placement: DEItemPlacement }>>;
    /** Read a set of subtrees in one query. Roots are excluded, sibling order is preserved. */
    getItemDescendants(itemIds: string[]): Promise<Array<{ item: DEItem, parentId: string, relation: "containing" | "ontop" }>>;
    getItem(itemId: string): Promise<DEItem | null>;
    /** Follow item and carrier parents to the effective slot. Unplaced trees resolve to two nulls. */
    getItemLocationAndLocationSlot(itemId: string): Promise<DELocationAndLocationSlot>;
    /** Only unplaced roots. Their descendants stay attached. */
    getUnplacedItems(): Promise<DEItem[]>;
    moveItemToUnplaced(itemId: string): Promise<void>;
    getWearingItems(charId: string): Promise<DEItem[]>;
    getCarryingItems(charId: string): Promise<DEItem[]>;
    getItemsInsideOfItem(itemId: string): Promise<DEItem[]>;
    getItemsOnTopOfItem(itemId: string): Promise<DEItem[]>;
    /** All items at the effective location, including nested, carried, and worn items. */
    getItemsAtLocation(locationId: string): Promise<DEItem[]>;
    /** All items whose parent chain ends at this location and slot. */
    getItemsAtLocationSlot(locationId: string, slotId: string): Promise<DEItem[]>;
    /** Only items placed directly in this slot. Use these roots for tree traversal. */
    getItemsDirectlyAtLocationSlot(locationId: string, slotId: string): Promise<DEItem[]>;
    moveItemToBeCarriedByCharacter(itemId: string, charId: string): Promise<void>;
    moveItemToBeWornByCharacter(itemId: string, charId: string): Promise<void>;
    moveItemToLocationSlot(itemId: string, locationId: string, slotId: string): Promise<void>;
    moveItemToBeOnTopOfItem(itemId: string, topOfItemId: string): Promise<void>;
    moveItemToBeInsideOfItem(itemId: string, insideOfItemId: string): Promise<void>;
    /** Replace supplied fields, preserving ID and placement. Returns null for a missing ID. */
    updateItem(itemId: string, item: Partial<Omit<DEItem, "id">>): Promise<DEItem | null>;
    /**
     * Promote contents and items on top to this item's placement. Children of
     * unplaced items become unplaced. Held items drop their contents in the
     * holder's current slot. Character occupants move to the parent or are released.
     */
    destroyItem(itemId: string): Promise<void>;
    /** Delete this item and its item descendants. Occupants move to the nearest
     * surviving parent, the holder's slot, or unplaced if there is no such slot. */
    destroyRecursive(itemId: string): Promise<void>;
}

declare interface DEDatabasePerspectiveFns {
    /** Serialize a character perspective snapshot as a JSON document and return its new storage id. If deleteAllPrevious is true, remove earlier snapshots for the same observer. */
    storePerspective(perspective: DEPerspective, deleteAllPrevious: boolean): Promise<string>;
    /** Retrieve a stored character perspective snapshot by its id, or null if absent. */
    getPerspectiveById(perspectiveId: string): Promise<DEPerspective | null>;
    /** This observer's most recently stored snapshot, without memory filtering; null if absent. */
    getLastPerspectiveOfCharacter(charId: string): Promise<DEPerspective | null>;
}

declare interface DEDatabaseSearchOptions {
    /** Literal substring filter using SQLite case folding. Percent and underscore are ordinary characters. */
    fullTextMatch?: string;
    /** Average similarity across these query texts. */
    embeddingMatchAll?: string[];
    /** Highest similarity to any of these query texts. */
    embeddingMatchAny?: string[];
    /** Average dissimilarity (1 minus similarity) across these query texts. */
    embeddingExcludeAll?: string[];
    /** Highest dissimilarity to any of these query texts. */
    embeddingExcludeAny?: string[];
    /**
     * Minimum average score across nonempty embedding rules. Defaults to the model's "strong" threshold.
     */
    embeddingMatchThreshold?: "strong" | "medium" | "weak";
    /** Exact concept tags that must all be present. */
    mustHaveAllConceptTags?: string[];
    /** Exact concept tags, at least one of which must be present. */
    mustHaveAnyConceptTag?: string[];
    /** Exact tags that must all be present. Intended primarily for construction. */
    mustHaveAllTags?: string[];
    /** Exact tags, at least one of which must be present. Intended primarily for construction. */
    mustHaveAnyTags?: string[];
    /** NLI statement that must conflict with the memory in either direction. */
    mustConflict?: string;
    /** NLI statement that must entail or be entailed by the memory. */
    mustComplement?: string;
    /**
     * Minimum bidirectional conflict score when mustConflict is set. Numeric defaults are given by the NLI model.
     * The default is "strong"
     */
    conflictThreshold?: "strong" | "medium" | "weak";
    /**
     * Minimum bidirectional complement score when mustComplement is set. Numeric defaults are given by the NLI model.
     * The default is "strong"
     */
    complementThreshold?: "strong" | "medium" | "weak";
    /**
     * Stop NLI evaluation once this many matches are found. Each batch requests at
     * most the remaining number of matches. Rejections can require more comparisons.
     * Zero skips NLI and returns no matches. Omit to evaluate the full selected page.
     */
    limitNLI?: number;
    type: DECollectiveMemory["memoryType"];
    /** Character IDs that must be involved in the memory, at least for events. */
    charIdsMustBeInvolved?: string[];
    /** Location ID associated with the memory, at least for events. */
    locationId?: string;
    /**
     * Location slot ID associated with the memory, at least for events. If locationId is also provided, the slot must be in that location.
     */
    locationSlotId?: string;
    /** Maximum results to take after embedding filtering and before NLI evaluation. */
    limit: number;
    /** Number of results to skip after embedding filtering and before NLI evaluation. */
    offset: number;
}

declare interface DEDatabaseIndividualSearchOptions extends DEDatabaseSearchOptions {
    /**
     * Minimum confidence of the character's belief in the memory. Defaults to 0.
     */
    minConfidence?: number;
    /**
     * Maximum confidence of the character's belief in the memory. Defaults to 1.
     */
    maxConfidence?: number;
    /**
     * Memory must have been learned from one of these characters.
     */
    learnedFromCharIds?: string;
    /**
     * Get only the last learned memory for the criteria
     */
    lastLearned?: boolean;
}

declare type DEDatabaseIndividualCountOptions = Omit<DEDatabaseIndividualSearchOptions,
    "mustConflict" | "mustComplement" | "conflictThreshold" | "complementThreshold" | "limitNLI" |
    "limit" | "offset" | "lastLearned"
>;

declare type DECollectiveMemoryInput = DECollectiveMemoryDetails & ({
    /**
     * Events describe a character's experiences in the world at a given time.
     * A biography describes a character's origins or backstory. Characters can share
     * a biography, which can branch as their stories progress and it is updated.
     * A recap records a specific past memory of a character or group of characters.
     * A species-belief records knowledge about other characters' species.
     * Include the exact species name in conceptTags when the character knows it.
     */
    memoryType: "belief" | "species-belief" | "event" | "biography" | "recap";
    /** Use {{char}} to refer to the character who receives this memory. */
    content: string;
    /** Belief concepts. Use an empty array for events, biographies and recaps. */
    conceptTags: string[];
    intelligence: number;
} | {
    /** Encounters with one species or item name, optionally grouped by location, time and participants. */
    memoryType: "species-contact" | "item-contact";
    /** Number of encounters as a numeric string. Missing, blank or invalid numbers are treated as "1". */
    content: string;
    /** The species or exact item name encountered. */
    conceptTags: [string];
    intelligence?: never;
});

declare interface DECollectiveMemoryDetails {
    involvedCharacters: string[];
    tags: string[];
    locationId?: string;
    locationSlotId?: string;
    /**
     * Optional freeform location name
     */
    locationName?: string;
    /** Absolute event, contact or recap time. Only recaps require a time. */
    happenedTime?: DETimeDescription;
    /** Alternative to happenedTime for events, contacts and recaps, in whole seconds at or before simulation start. */
    relativeHappenedTime?: bigint;
    /** For contacts, 1 minus the fraction of characters who experienced these encounters. */
    rareness: number;
}

declare type DECollectiveMemory = DECollectiveMemoryInput & { memoryId: string };

declare interface DEIndividualMemoryBase {
    /** Character who holds this memory. */
    characterId: string;
    confidence: number;
    adquiredFrom: string;
    learnedTime: DETimeDescription;
    learnedAt: string;
    learnedAtLocationId: string;
    level: 1 | 2 | 3 | 4 | 5;
}

declare type DEIndividualMemory = DECollectiveMemory & DEIndividualMemoryBase;

/** The holder identifies the assignment. Only supplied personal details are changed. */
declare type DEIndividualMemoryUpdate = Pick<DEIndividualMemoryBase, "characterId"> & Partial<DEIndividualMemoryBase>;

declare type DEDatabaseCollectiveMemorySearchResult = DECollectiveMemory & {
    /**
     * Average embedding rule score from 0 to 1, or the fraction of requested tags
     * and concepts matched when there are no embedding rules. Defaults to 1.
     * Full text matching only filters results.
     */
    score: number;
    /** Maximum of the forward and reverse contradiction scores. */
    conflictScore?: "strong" | "medium" | "weak";
    conflictNumericScore?: number;
    /** Maximum of the forward and reverse entailment scores. */
    complementScore?: "strong" | "medium" | "weak";
    complementNumericScore?: number;
}

declare interface DEDatabaseSearchResult<T> {
    results: T[];
    /**
     * Whether there are more potential results available beyond the current limit and offset.
     * since the NLI evaluation is done after the limit and offset, it is possible that there are more results that match the NLI evaluation but were not included in the current result set due to the limit and offset.
     */
    potentiallyMoreResultsAvailable: boolean;
    /** Number of candidates on the requested page before NLI. */
    preNLIResultsCount: number;
    /** Number of results returned after NLI filtering and limitNLI. */
    postNLIResultsCount: number;
}

declare type DEDatabaseIndividualMemorySearchResult = DEDatabaseCollectiveMemorySearchResult & DEIndividualMemoryBase;

declare interface DEDatabaseMemoryFns {
    /** Create a memory in the active transaction. Set noEmbedding to defer vector generation until rebuild. */
    createCollectiveMemory(memory: DECollectiveMemoryInput, options?: { noEmbedding?: boolean }): Promise<string>;
    /**
     * Update supplied fields in the active transaction. Explicit undefined clears an optional location field.
     * Only changed content regenerates the embedding. With noEmbedding, changed content clears it for rebuild.
     */
    updateCollectiveMemory(memoryId: string, memory: Partial<Omit<DECollectiveMemory, "memoryId">>, options?: { noEmbedding?: boolean }): Promise<void>;
    /** Assign or update the holder's personal details in the active transaction. */
    assignMemoryToCharacter(memoryId: string, personalization: DEIndividualMemoryBase): Promise<void>;
    /** Update an existing holder in the active transaction. */
    updateAssignedMemoryToCharacter(memoryId: string, personalization: DEIndividualMemoryUpdate): Promise<void>;
    /**
     * Search the memories known to a specific character. Search rank determines the
     * page selected by limit and offset. With mustConflict or mustComplement, NLI
     * evaluates and returns that page's matches in descending character confidence,
     * preserving search rank for ties. Evaluation stops at limitNLI matches.
     */
    searchIndividualMemory(charId: string, options: DEDatabaseIndividualSearchOptions): Promise<DEDatabaseSearchResult<DEDatabaseIndividualMemorySearchResult>>;
    /** Count matching memories without fetching their contents or evaluating NLI. */
    searchIndividualMemoryCountOnly(charId: string, options: DEDatabaseIndividualCountOptions): Promise<{ count: number }>;
    /** Search a collective memory from the collective mind */
    searchCollectiveMemory(options: DEDatabaseSearchOptions): Promise<DEDatabaseSearchResult<DEDatabaseCollectiveMemorySearchResult>>;
}

declare interface DEDatabase extends DEDatabaseConversationFns, DEDatabasePerspectiveFns, DETransactionFns, DEDatabaseItemFns, DEDatabaseCharacterFns, DEDatabaseMemoryFns {
}

declare type DE = DEObject;

declare interface DEScriptExposedStateInjection {
    world: Record<string, any>;
    characters: Record<string, Record<string, any>>;
    user: Record<string, any>;
}

declare type DEScriptExposeProperties = Record<string, {
    /**
     * Type of the property, this is used to validate the value of the property when it is set
     */
    type: "string" | "integer-positive" | "integer-positive-nonzero" | "integer" | "number-positive" | "number-positive-nonzero" | "number" | "boolean";
    /**
     * Optional options for the property, this will turn it into a selector
     */
    options?: Array<{
        label: string;
        value: string | number | boolean;
        description?: string;
        /**
         * Optional warning to show for modified values, this is used to warn the user that the value they are setting might have unintended consequences
         */
        warning?: string;
    }>;
    /**
     * Human readable label for the property, this is used to display the property in the UI
     */
    label: string;
    /**
     * Description of the exposed property, this is used to explain to the user what the property does and how it affects the world
     */
    description?: string;
    /**
     * Display default for the property, this value is not guaranteed to be passed or set, this is merely
     * for display purposes, it might or might not be passed to the state
     */
    displayDefault: string | number | boolean;
    /** Warning shown when this property differs from its display default. */
    warning?: string;
    /**
     * Where the property that is set will reside
     * DE.world.state for world properties, DE.characters[charId].state for character properties
     */
    propertyLocation: "world" | "characters";
    /**
     * If the property is a character property, this is the list of character scriptGivenIds that this property will affect, if not provided it will affect all characters
     */
    affectOnlyCharactersWithScriptGivenId?: string[];
    /**
     * Whether this property cannot affect the user character
     */
    affectOnlyCharactersDeniesUser?: boolean;
    /**
     * Whether this property can only affect characters that that have a metadata value in their expose set to a truthy value
     */
    affectOnlyCharactersRequiresExposeMetadataTruthyValue?: string[];
    /**
     * Every listed key must be absent or falsy in the character's exposed metadata.
     */
    affectOnlyCharactersRequiresExposeMetadataFalsyValue?: string[];
}>;

declare type DEScriptExposeCharacter = {
    asset?: string;
    scriptGivenId: string;
    description?: string;
    details: {
        [key: string]: string | number | boolean;
    };
    metadata?: {
        [key: string]: any;
    };
}

declare type DEScriptExposeCharacters = Record<string, DEScriptExposeCharacter>;

declare interface DEScript {
    type: "world" | "characters" | "world-mechanic" | "character-mechanic" | "misc";

    /**
     * The language code of the script, the engine set language, and the server should be the same and match
     */
    language: string;

    /**
     * Description for the script
     */
    description?: string;

    /**
     * Arbitrary metadata
     */
    metadata?: {
        [key: string]: any;
    };

    /**
     * Exposes properties that serve as configuration, these are set by the UI
     * and are meant to be used by the UI
     */
    exposeProperties?: DEScriptExposeProperties;

    /**
     * Exposes a character to make it playable
     */
    exposeCharacters?: DEScriptExposeCharacters;

    /**
     * Initialize gets called when the script is loaded, before the world is initialized, this is useful for setting up any necessary properties, functions, or other things that need to be in place before the world starts
     * @param DE
     * @param isNewGame Create starting items only when true. Loading a save restores the existing rows.
     */
    initialize?(DE: DEObject, isNewGame: boolean): Promise<void> | void;

    /**
     * Called when a character needs clothing, during spawn time allowing the script to provide appropriate clothing for the character
     * 
     * Note that this is a special script call (basically called after the first scene has started and the clock is ready) and only called for characters that are set with the "clothing" property set to "auto"
     * if you want to override all clothing regardless of the value of this property, you can use onWorldClockReady and override whatever clothing you might want
     * 
     * @param DE 
     * @param character
     * @returns true if the character was handled and given clothing, false if the character was not handled
     */
    onCharacterNeedsClothing?(DE: DEObject, character: DECompleteCharacterReference, fitment: "tight" | "loose" | "normal"): Promise<boolean> | boolean;

    /**
     * Important script where all the logic for the world is installed, this is where you set up the world, locations, characters, connections, etc... and also where you set up the main scene of the world and other important scenes
     * this function has a priority order where world functions get called first, then character functions, then world mechanic functions, then character mechanic functions, and finally misc functions, this means that if you have a world function and a character function with the same name, the world function will get called first, this allows for better organization of the code and also allows for more control over the execution order of the functions
     * @param DE 
     */
    onWorldInitialized?(DE: DEObject): Promise<void> | void;

    /**
     * Called after the world is initialized and the first scene has started, allowing for any necessary actions or preparations to be performed at this stage
     * @param DE 
     */
    onWorldClockReady?(DE: DEObject): Promise<void> | void;

    /**
     * Called before a character's inference is executed, allowing for any necessary preparations
     * @param DE 
     * @param character 
     */
    onInferencePrepareToExecute?(DE: DEObject, character: DECompleteCharacterReference): Promise<void> | void;

    /**
     * Called after a character's inference is executed, allowing for any necessary follow-up actions based on the inference results, the info parameter provides details about the inference results, such as the primary emotion detected, the emotional range, whether the character has died or reached a dead end, and a message describing the inference outcome
     * @param DE 
     * @param character 
     * @param info 
     */
    onInferenceExecuted?(DE: DEObject, character: DECompleteCharacterReference): Promise<void> | void;

    /**
     * Called whenever a scene just started, but hasn't set up yet, allowing for any necessary preparations or actions to be performed right at the start of the scene, before the characters interact and before the scene is fully set up
     * 
     * @param DE 
     * @param scene 
     */
    onSceneStarted?(DE: DEObject, scene: DEScene): Promise<void> | void;
    /**
     * Called after a scene has started and is fully set up, right before the user's turn to talk
     * @param DE 
     * @param scene 
     */
    onSceneReady?(DE: DEObject, scene: DEScene): Promise<void> | void;
    /**
     * Called whenever a character wants to wander in the background, allowing for a standard simulation type of characters in the
     * background without LLM
     * 
     * If a character does not have wander behaviour they just stand still and do nothing unless the user interacts with them
     * 
     * The wander system can also make characters try to get away from user, for example, if the wander system says they need
     * to go to work, but the user is talking to them at home, they are injected into the prompt that the wander system wants
     * control and the character may try to leave the user to go to work, it's possible the user follows them
     * 
     * In order to build a belivable simulation, the wander system makes uses of the character social dynamics object and has
     * many utilities to make characters interact with each other in the background, make rumors, perform actions, etc... without the user's direct involvement,
     * but still making it feel alive and dynamic as they build a background story for the world
     * 
     * The wander system is purposefully left blank, so the developer can implement it as they see fit, with many functions
     * available in the utilities to help define the wander behaviour, for example, you can make characters have a routine where they go to work in the morning, then go to the gym, then go back home, etc...
     * or you can make them have a more dynamic wander behaviour where they interact with other characters in the background, make rumors, perform actions, etc... the possibilities are endless
     * 
     * The important thing is that they have a story, the LLM will make sense of the past wander actions once the character interacts with the user,
     * and it will make the character refer to those past wander actions in a coherent way, making the world feel more alive and dynamic
     *
     * @param DE 
     */
    onWander?(DE: DEObject): Promise<DEWanderAction> | DEWanderAction;

    /**
     * Other exports
     */
    [key: string]: any;
}

/**
 * A registry mapping script keys ("namespace/id") to their export types.
 * Extend this via declaration merging in your own `.d.ts` file to get automatic
 * return-type inference from `importScript` calls without any casting.
 *
 * @example
 * // In a custom types file (e.g. js/types/my-scripts.d.ts):
 * declare interface DEScriptRegistry {
 *     "bond-systems/my-custom-system": DEScript & {
 *         mySpecialMethod(DE: DEObject): void;
 *     };
 * }
 *
 * // importScript will then return the registered type automatically:
 * const script = await importScript("bond-systems", "my-custom-system");
 * script.mySpecialMethod(DE); // fully typed!
 *
 * @remarks
 * For scripts not yet registered here, `importScript` returns `DEScript | null`.
 * You can also cast at the call site:
 *
 * const bondSystem = /** @type {DEScript & { myProp: string }} *\/ (
 *     await importScript("bond-systems", "sfw-simplified-standard")
 * );
 */
declare interface DEScriptRegistry { }

/** Extract the namespace portion from a `"namespace/id"` registry key */
type _ScriptNS<K extends string = keyof DEScriptRegistry & string> =
    K extends `${infer NS}/${string}` ? NS : never;

/** Extract the id portion from a registry key that matches a given namespace */
type _ScriptID<NS extends string, K extends string = keyof DEScriptRegistry & string> =
    K extends `${NS}/${infer ID}` ? ID : never;

/**
 * The per-script module object, analogous to CommonJS `module`.
 * Set `engine.exports` to define what the script exposes to callers of `importScript`.
 * Internally `exports` starts as `{}` and can be `null` in some edge cases.
 */
declare interface engine {
    /**
     * The script's public API, analogous to `module.exports`.
     * Assign a {@link DEScript}
     */
    exports: DEScript;
    /**
     * The script's id regardless of namespace, e.g. `"sfw-simplified-standard"`. This is the last segment of the logical address.
     */
    scriptId: Readonly<string>;
    /**
     * The script's namespace, e.g. `"bond-systems"`. This is the first segment of the logical address.
     */
    scriptNamespace: Readonly<string>;
    /**
     * The script's logical address, e.g. `"bond-systems/sfw-simplified-standard"`. This is the combination of namespace and id.
     */
    script: Readonly<string>;
}
declare var engine: engine;

/**
 * Imports a script by logical address (`namespace` + `id`), not a file path.
 * At runtime the resolver maps this to a file (e.g. `default-scripts/namespace/id.js`).
 *
 * Return type is inferred from {@link DEScriptRegistry} when the `"namespace/id"` key
 * is registered there; otherwise falls back to `DEScript | null`.
 *
 * When `DEScriptRegistry` has entries, both `namespace` and `id` will autocomplete
 * with registered values while still accepting arbitrary strings for unregistered scripts.
 *
 * @param namespace - The script category / namespace (e.g. `"bond-systems"`)
 * @param id        - The script identifier within the namespace (e.g. `"sfw-simplified-standard"`)
 * @param options   - `{ optional: true }` suppresses errors when the script cannot be resolved
 *
 * @example
 * // Unregistered — returns DEScript, no null:
 * const sys = await importScript("bond-systems", "sfw-simplified-standard");
 *
 * // With optional: true — may return null:
 * const sys = await importScript("bond-systems", "sfw-simplified-standard", { optional: true });
 *
 * // Registered in DEScriptRegistry — fully typed, no cast needed:
 * const sys = await importScript("bond-systems", "my-registered-system");
 * sys.myMethod(); // typed!
 */
declare var importScript: {
    <NS extends _ScriptNS | (string & {}), ID extends _ScriptID<NS & string> | (string & {})>(
        namespace: NS,
        id: ID,
        options: { optional: true }
    ): Promise<
        `${NS}/${ID}` extends keyof DEScriptRegistry
        ? DEScriptRegistry[`${NS}/${ID}`] | null
        : DEScript | null
    >;
    <NS extends _ScriptNS | (string & {}), ID extends _ScriptID<NS & string> | (string & {})>(
        namespace: NS,
        id: ID,
        options?: { optional?: false }
    ): Promise<
        `${NS}/${ID}` extends keyof DEScriptRegistry
        ? DEScriptRegistry[`${NS}/${ID}`]
        : DEScript
    >;
};

/**
 * Imports a memory block by logical address (`namespace` + `blockFile`), not a file path.
 * At runtime the resolver maps this to a file (e.g. `default-memoryblocks/namespace/blockFile.gz`).
 */
declare var importMemoryBlock: {
    (namespace: string, blockFile: string, options: { optional: true }): Promise<DEMemoryBlock | null>;
    (namespace: string, blockFile: string, options?: { optional?: false }): Promise<DEMemoryBlock>;
};
