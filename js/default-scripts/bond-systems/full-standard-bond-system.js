/**
 * A standard 4 dimensional bond system with a lot of fine tuning, designed for SFW and NSFW characters alike
 */

/**
 * @typedef {Object} FSSIntimateActionReasoning
 * @property {"strongly yes"|"yes"|"strongly no"|"no"|"maybe"} value
 * @property {string|null} reason
 */

/**
 * @typedef {Object} FSSIntimateActionInfo
 * @property {"slight" | "moderate" | "strong" | false} attractionLevel
 * @property {boolean} isFamily
 * @property {boolean} inPublicAroundFamilyOnly
 * @property {boolean} inPublicAroundFriendsOnly
 * @property {boolean} inPublicAroundStrangersOnly
 * @property {boolean} inPrivateLocationAloneTogether
 * @property {boolean} inPublicLocationAloneTogether
 * @property {DECompleteCharacterReference} char
 * @property {DECompleteCharacterReference} other
 */

/**
 * @template {PropertyKey} AffectionKey
 * @template {PropertyKey} IntimateAffectionKey
 * @template {PropertyKey} SexKey
 * @typedef {Object} FSSDefinition
 * @property {DEStringTemplateCharAndOther} description
 * @property {(info: FSSIntimateActionInfo) => boolean} noticesThemInACrowd
 * @property {(info: FSSIntimateActionInfo) => FSSIntimateActionReasoning} openToAffection
 * @property {(info: FSSIntimateActionInfo) => FSSIntimateActionReasoning} openToIntimateAffection
 * @property {(info: FSSIntimateActionInfo) => FSSIntimateActionReasoning} openToSex
 * @property {(info: FSSIntimateActionInfo) => DESocialAction[]} proneToInitiatingAffection
 * @property {(info: FSSIntimateActionInfo) => DESocialAction[]} proneToInitiatingIntimateAffection
 * @property {(info: FSSIntimateActionInfo) => DESocialAction[]} proneToInitiatingSex
 * @property {(info: FSSIntimateActionInfo) => Record<AffectionKey, FSSIntimateActionReasoning>} affectionResponses
 * @property {(info: FSSIntimateActionInfo) => Record<IntimateAffectionKey, FSSIntimateActionReasoning>} intimateAffectionResponses
 * @property {(info: FSSIntimateActionInfo) => Record<SexKey, FSSIntimateActionReasoning>} sexResponses
 * @property {string} [relationshipName]
 */

/**
 * @template {PropertyKey} AffectionKey
 * @template {PropertyKey} IntimateAffectionKey
 * @template {PropertyKey} SexKey
 * @typedef {Object} FSS4DOptions
 * 
 * @property {number} [negativityBiasMultiplier] Multiplier for negative bond changes, default 1.5
 * @property {number} [positivityBiasMultiplier] Multiplier for bond changes with strangers when the change is positive, default 1.0
 * 
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} foe_n100_n50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} hostile_n50_n35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} antagonistic_n35_n20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} unfriendly_n20_n10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} unpleasant_n10_0
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} acquaintance_0_10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} friendly_10_20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} goodFriend_20_35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} closeFriend_35_50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} bestFriend_50_100
 * 
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} strangerBad_n100_n5
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} strangerNeutral_n5_5
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} strangerGood_5_100
 * 
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} abuser_50_100
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} stalker_35_50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} obsessive_20_35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} creep_10_20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} neutral_0_10
 * 
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} noRomanticInterest_0_10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} slightRomanticInterest_10_20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} romanticInterest_20_35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} strongRomanticInterest_35_50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} deepInLove_50_100
 * 
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} satanHimself_75_100
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} pureEvil_50_75
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} evil_35_50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} bad_20_35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} mischievous_10_20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} neutral_0_10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} good_n10_0
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} virtuous_n20_n10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} aPureSoul_n35_n20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} anAngel_n50_n35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} incapableOfWrong_n100_n50
 * 
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} totallyIncompetent_n100_n50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} deeplyIncompetent_n50_n35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} incompetent_n35_n20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} mediocre_n20_n10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} barelyCompetent_n10_0
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} neutral_0_10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} somewhatCompetent_10_20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} competent_20_35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} highlyCompetent_35_50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} masterOfTheCraft_50_100
 * 
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} betrayerMasterOfLies_n100_n50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} extremelyDeceitful_n50_n35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} deceitful_n35_n20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} questionable_n20_n10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} unreliable_n10_0
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} neutral_0_10
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} trustworthy_10_20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} honest_20_35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} veryHonest_35_50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} incorruptible_50_100
 * 
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} needsSomeProtection_10_20
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} needsProtection_20_35
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} needsALotOfProtection_35_50
 * @property {FSSDefinition<AffectionKey, IntimateAffectionKey, SexKey>} needsConstantProtection_50_100
 *
 * @property {boolean} denyFamilyRomanticInterest
 * @property {"positive" | "neutral" | "negative"} startsWithStrangersAt
 * @property {"none" | "light" | "moderate" | "strong"} attractionBias
 */

/**
 * @template Responses
 * @typedef {Responses extends unknown ? keyof Responses : never} FSSResponseKeys
 */

/**
 * @template Definition
 * @template {PropertyKey} Callback
 * @typedef {Definition extends Record<Callback, (...args: never[]) => infer Responses>
 *     ? FSSResponseKeys<Responses> : never} FSSDefinitionActionKeys
 */

/**
 * Collect the keys from each response map before checking that every definition has them all.
 * @template {FSS4DOptions<PropertyKey, PropertyKey, PropertyKey>} Options
 * @template {"affectionResponses" | "intimateAffectionResponses" | "sexResponses"} Callback
 * @typedef {{
 *     [Range in keyof FSS4DOptions<PropertyKey, PropertyKey, PropertyKey>]-?: FSSDefinitionActionKeys<Options[Range], Callback>
 * }[keyof FSS4DOptions<PropertyKey, PropertyKey, PropertyKey>]} FSSOptionActionKeys
 */

// Bounds are inclusive. At a shared boundary the first matching range wins.
const RANGES = /** @type {const} */ ({
    bond: [
        ["acquaintance_0_10", 0, 10],
        ["friendly_10_20", 10, 20],
        ["goodFriend_20_35", 20, 35],
        ["closeFriend_35_50", 35, 50],
        ["bestFriend_50_100", 50, 100],
        ["foe_n100_n50", -100, -50],
        ["hostile_n50_n35", -50, -35],
        ["antagonistic_n35_n20", -35, -20],
        ["unfriendly_n20_n10", -20, -10],
        ["unpleasant_n10_0", -10, 0],
    ],
    competence: [
        ["neutral_0_10", 0, 10],
        ["somewhatCompetent_10_20", 10, 20],
        ["competent_20_35", 20, 35],
        ["highlyCompetent_35_50", 35, 50],
        ["masterOfTheCraft_50_100", 50, 100],
        ["totallyIncompetent_n100_n50", -100, -50],
        ["deeplyIncompetent_n50_n35", -50, -35],
        ["incompetent_n35_n20", -35, -20],
        ["mediocre_n20_n10", -20, -10],
        ["barelyCompetent_n10_0", -10, 0],
    ],
    creep: [
        ["neutral_0_10", 0, 10],
        ["creep_10_20", 10, 20],
        ["obsessive_20_35", 20, 35],
        ["stalker_35_50", 35, 50],
        ["abuser_50_100", 50, 100],
    ],
    maliciousness: [
        ["neutral_0_10", 0, 10],
        ["mischievous_10_20", 10, 20],
        ["bad_20_35", 20, 35],
        ["evil_35_50", 35, 50],
        ["pureEvil_50_75", 50, 75],
        ["satanHimself_75_100", 75, 100],
        ["incapableOfWrong_n100_n50", -100, -50],
        ["anAngel_n50_n35", -50, -35],
        ["aPureSoul_n35_n20", -35, -20],
        ["virtuous_n20_n10", -20, -10],
        ["good_n10_0", -10, 0],
    ],
    romance: [
        ["noRomanticInterest_0_10", 0, 10],
        ["slightRomanticInterest_10_20", 10, 20],
        ["romanticInterest_20_35", 20, 35],
        ["strongRomanticInterest_35_50", 35, 50],
        ["deepInLove_50_100", 50, 100],
    ],
    stranger: [
        ["strangerNeutral_n5_5", -5, 5],
        ["strangerGood_5_100", 5, 100],
        ["strangerBad_n100_n5", -100, -5],
    ],
    trust: [
        ["neutral_0_10", 0, 10],
        ["trustworthy_10_20", 10, 20],
        ["honest_20_35", 20, 35],
        ["veryHonest_35_50", 35, 50],
        ["incorruptible_50_100", 50, 100],
        ["betrayerMasterOfLies_n100_n50", -100, -50],
        ["extremelyDeceitful_n50_n35", -50, -35],
        ["deceitful_n35_n20", -35, -20],
        ["questionable_n20_n10", -20, -10],
        ["unreliable_n10_0", -10, 0],
    ],
    caretaker: [
        ["neutral_0_10", 0, 10],
        ["needsSomeProtection_10_20", 10, 20],
        ["needsProtection_20_35", 20, 35],
        ["needsALotOfProtection_35_50", 35, 50],
        ["needsConstantProtection_50_100", 50, 100],
    ],
});


/**
 * @typedef {Object} FSSBondValue
 * @property {number} bond - The bond value, a number from -100 to 100, where negative values represent negative bonds and positive values represent positive bonds
 * @property {number} caretaker - How much the character feels the other needs their care or protection, from 0 to 100.
 * @property {number} competence - A number from -100 to 100 that represents how competent the character perceives the other character to be, higher means more competent, this is used to determine how the character perceives the other character's competence and how they react to them
 * @property {number} creep - this replaces creepy bonds
 * @property {number} maliciousness - How malicious they see this character to be as
 * @property {number} romance - The romantic interest bond value, indicating how romantically interested the character is in the other character
 * @property {number} stranger - The stranger bond value and how positively or negatively they feel about such stranger
 * @property {number} trust - How much they are likely to trust the other character, 0 neutral, 100 high trust, -100 high distrust, this is used to determine how the character perceives the other character's trustworthiness and how they react to them
 * @property {boolean} isStranger - Whether the other character is a stranger to the character, this is used to determine how the character perceives the other character and how they react to them
 */

const AFFECTION_WEIGHTS = {
    "strongly no": -2,
    no: -1,
    maybe: 0,
    yes: 1,
    "strongly yes": 2,
};

const AFFECTION_REACTIONS = {
    "strongly not": "Strongly opposed to the action",
    not: "Not open to the action",
    slight: "Slightly open to the action",
    moderate: "Moderately open to the action",
    very: "Very open to the action",
};

/**
 * @param {FSSIntimateActionReasoning[]} responses
 * @returns {DEOpenToSocialResponse}
 */
function summarizeAffection(responses) {
    const reasons = [];
    let score = 0;
    for (const response of responses) {
        score += AFFECTION_WEIGHTS[response.value];
        if (response.reason) reasons.push(response.reason);
    }

    // A zero score with at least one response reflects tentative openness.
    const value = score < -1.25 ? "strongly not"
        : responses.length === 0 || score < 0 ? "not"
        : score === 0 ? "slight"
        : score === 1 ? "moderate"
        : "very";
    return { value, reason: reasons.join(", ") };
}

/**
 * @template {FSS4DOptions<PropertyKey, PropertyKey, PropertyKey>} Options
 * @param {DEObject} DE
 * @param {Omit<DECompleteCharacterReference, "id" | "scriptGivenId" | "bondSystem">} character
 * @param {Options & FSS4DOptions<
 *     FSSOptionActionKeys<Options, "affectionResponses">,
 *     FSSOptionActionKeys<Options, "intimateAffectionResponses">,
 *     FSSOptionActionKeys<Options, "sexResponses">
 * >} options
 * @returns {Omit<DECompleteCharacterReference, "id" | "scriptGivenId">}
 */
function setup(DE, character, options) {
    const forcedCharacterWithBonds = /** @type {Omit<DECompleteCharacterReference, "id" | "scriptGivenId">} */ (character);

    /**
     * @param {keyof typeof RANGES} dimension
     * @param {number} value
     */
    function findDefinition(dimension, value) {
        const range = RANGES[dimension].find(([, min, max]) => value >= min && value <= max);
        return range && options[range[0]];
    }

    /** @param {DEBondValue} bond */
    function* activeDefinitions(bond) {
        /** @type {Array<keyof typeof RANGES>} */
        const dimensions = [
            bond.isStranger ? "stranger" : "bond",
            "competence", "creep", "maliciousness", "romance", "trust", "caretaker",
        ];
        for (const dimension of dimensions) {
            const value = dimension === "caretaker" ? bond.caretaker ?? 0 : bond[dimension];
            const definition = findDefinition(dimension, value);
            if (definition) yield definition;
        }
    }

    /**
     * @param {keyof typeof RANGES} dimension
     * @param {DEStringTemplateInfoCharAndOtherWithNumericBondValue} info
     */
    function describeRange(dimension, info) {
        const description = findDefinition(dimension, info.value)?.description ?? "";
        return typeof description === "string" ? description : description(info);
    }

    /**
     * @param {DECompleteCharacterReference} char
     * @param {DECompleteCharacterReference} other
     * @returns {FSSIntimateActionInfo}
     */
    function getIntimateActionInfo(char, other) {
        const location = DE.stateFor[char.id]?.location;
        const locationRef = location ? DE.world.locations[location] : undefined;
        const inPrivateLocation = !!locationRef?.isPrivate;
        const aloneTogether = !!locationRef && !!DE.stateFor[other.id] && char.id !== other.id
            && DE.utils.characterInfo.isAloneWith(char, other);
        const bonds = DE.bonds[char.id]?.list ?? [];
        const bystanderGroups = new Set();
        if (location && !inPrivateLocation) {
            for (const [id, state] of Object.entries(DE.stateFor)) {
                if (id === char.id || id === other.id || state.location !== location || state.deadEnded) {
                    continue;
                }
                const bystanderBond = bonds.find(entry => entry.towards === id);
                if (bystanderBond?.seesAsFamilyRelation) {
                    bystanderGroups.add("family");
                } else if (!bystanderBond || bystanderBond.bondValue.isStranger) {
                    bystanderGroups.add("stranger");
                } else if (["friend", "bestFriend", "goodFriend", "closeFriend"].includes(char.bondSystem.bondGraduation(bystanderBond.bondValue))) {
                    bystanderGroups.add("friend");
                } else {
                    bystanderGroups.add("other");
                }
            }
        }

        /** @type {FSSIntimateActionInfo} */
        const info = {
            char,
            other,
            attractionLevel: DE.utils.bonds.isAttractedToWithLevel(char, other),
            isFamily: !!bonds.find(entry => entry.towards === other.id)?.seesAsFamilyRelation,
            inPrivateLocationAloneTogether: inPrivateLocation && aloneTogether,
            inPublicLocationAloneTogether: !inPrivateLocation && aloneTogether,
            inPublicAroundFamilyOnly: bystanderGroups.size === 1 && bystanderGroups.has("family"),
            inPublicAroundFriendsOnly: bystanderGroups.size === 1 && bystanderGroups.has("friend"),
            inPublicAroundStrangersOnly: bystanderGroups.size === 1 && bystanderGroups.has("stranger"),
        };

        return info;
    }

    forcedCharacterWithBonds.bondSystem = {
        system: "STANDARD_FULL",
        negativityBiasMultiplier: options.negativityBiasMultiplier ?? 1, // Multiplier for bond changes
        positivityBiasMultiplier: options.positivityBiasMultiplier ?? 1, // Multiplier for bond changes with strangers when the change is positive
        romanceGraduation: (bond) => {
            if (bond.romance < 10) return "noRomanticInterest";
            if (bond.romance < 20) return "slightRomanticInterest";
            if (bond.romance < 35) return "romanticInterest";
            if (bond.romance < 50) return "strongRomanticInterest";
            return "deeplyInLove";
        },
        bondGraduation: (bond) => {
            if (bond.bond < -50) return "foe";
            if (bond.bond < -35) return "hostile";
            if (bond.bond < -20) return "antagonistic";
            if (bond.bond < -10) return "unfriendly";
            if (bond.bond < 0) return "unpleasant";
            if (bond.bond < 10) return "acquaintance";
            if (bond.bond < 20) return "friend";
            if (bond.bond < 35) return "goodFriend";
            if (bond.bond < 50) return "closeFriend";
            return "bestFriend";
        },
        strangerGraduation: (bond) => {
            if (bond.stranger < -5) return "strangerBad";
            if (bond.stranger < 5) return "strangerNeutral";
            return "strangerGood";
        },
        matrix: {
            bond: {
                template: (info) => describeRange("bond", info),
                tracks: "positive",
            },
            competence: {
                template: (info) => describeRange("competence", info),
                tracks: "neutral",
            },
            creep: {
                template: (info) => describeRange("creep", info),
                tracks: "negative",
            },
            maliciousness: {
                template: (info) => describeRange("maliciousness", info),
                tracks: "neutral",
            },
            romance: {
                template: (info) => describeRange("romance", info),
                tracks: "positive",
            },
            stranger: {
                template: (info) => describeRange("stranger", info),
                tracks: "positive",
            },
            is_stranger: {
                template: null,
                tracks: "neutral",
            },
            trust: {
                template: (info) => describeRange("trust", info),
                tracks: "positive",
            },
            caretaker: {
                template: (info) => describeRange("caretaker", info),
                tracks: "neutral",
            },
        },
        relationshipName: (bond) => {
            /**
             * @type {Array<keyof typeof RANGES>}
             */
            const allDimensions = [bond.isStranger ? "stranger" : "bond", "competence", "creep", "maliciousness", "romance", "trust", "caretaker"];
            const accumulatedRelationshipNames = [];

            for (const dimension of allDimensions) {
                const value = bond[dimension];
                const definition = findDefinition(dimension, value);
                if (definition?.relationshipName) {
                    accumulatedRelationshipNames.push(definition.relationshipName);
                }
            }

            return accumulatedRelationshipNames.join(", ");
        },
        acceptableBehaviours: {
            "affection": {
                label: "Affection",
                openTo: (bond, char, other) => {
                    const info = getIntimateActionInfo(char, other);
                    const responses = [];
                    for (const definition of activeDefinitions(bond)) {
                        const response = definition.openToAffection(info);
                        if (response) responses.push(response);
                    }
                    return summarizeAffection(responses);
                },
                proneToInitiating: {
                    actions: (bond, char, other) => {
                        const info = getIntimateActionInfo(char, other);
                        const actions = [];
                        for (const definition of activeDefinitions(bond)) {
                            actions.push(...(definition.proneToInitiatingAffection?.(info) ?? []));
                        }
                        return actions;
                    },
                },
                responsesTo: (bond, char, other) => {
                    const info = getIntimateActionInfo(char, other);
                    /** @type {Map<PropertyKey, FSSIntimateActionReasoning[]>} */
                    const responsesByAction = new Map();
                    for (const definition of activeDefinitions(bond)) {
                        const responses = definition.affectionResponses?.(info);
                        if (!responses) continue;

                        for (const action of Reflect.ownKeys(responses)) {
                            const priorResponses = responsesByAction.get(action);
                            if (priorResponses) {
                                priorResponses.push(responses[action]);
                            } else {
                                responsesByAction.set(action, [responses[action]]);
                            }
                        }
                    }

                    return Array.from(responsesByAction, ([action, responses]) => {
                        const { value, reason } = summarizeAffection(responses);
                        const stance = AFFECTION_REACTIONS[value];
                        return {
                            action: String(action),
                            reaction: reason ? `${stance}. ${reason}` : stance,
                        };
                    });
                },
            },
        },
        firstImpressions: {
            baseline: {
                bond: 0,
                caretaker: 0,
                competence: 0,
                creep: 0,
                maliciousness: 0,
                romance: 0,
                stranger: options.startsWithStrangersAt === "positive" ? 5 : options.startsWithStrangersAt === "negative" ? -5 : 0,
                trust: 0,
                isStranger: 1,
            },
            modifiers: [
                {
                    shift: (bond, char, other) => {
                        const attraction = DE.utils.bonds.isAttractedToWithLevel(char, other);
                        const attractionBias = options.attractionBias;
                        const multiplier = attractionBias === "none" ? 0 : attractionBias === "light" ? 0.5 : attractionBias === "moderate" ? 1 : 2;
                        if (!attraction) return bond;
                        if (attraction === "moderate" || attraction === "slight") {
                            bond.stranger += 2.5 * multiplier;
                            bond.trust += 5 * multiplier;
                            bond.competence += 5 * multiplier;
                            bond.romance += 2.5 * multiplier;
                        } else if (attraction === "strong") {
                            bond.trust += 10 * multiplier;
                            bond.competence += 10 * multiplier;
                            bond.romance += 5 * multiplier;
                            bond.stranger += 5 * multiplier;
                        }
                        return bond;
                    }
                }
            ],
        },
        takesNotice: (bond, char, other) => {
            const info = getIntimateActionInfo(char, other);
            for (const definition of activeDefinitions(bond)) {
                if (definition.noticesThemInACrowd?.(info)) return true;
            }
            return false;
        },
        rewriteBond: (bond, char, other) => {
            return "";
        },
    };

    return forcedCharacterWithBonds;
}

engine.exports = {
    type: "misc",
    description: "A complex 10 dimensional bond system with a lot of fine tuning, designed for SFW and NSFW characters alike.",
    exposeProperties: {},
    language: "*",

    onWorldInitialized(DE) {
        const deUserCharacter = DE.user && DE.characters[DE.user];
        if (!deUserCharacter || deUserCharacter.bondSystem.system !== "UNKNOWN") return;

        /**
         * @param {boolean} [noticesThem]
         * @param {FSSIntimateActionReasoning["value"]} [affection]
         * @param {FSSIntimateActionReasoning["value"]} [intimateAffection]
         * @returns {FSSDefinition<never, never, never>}
         */
        const definition = (noticesThem = false, affection = "no", intimateAffection = "no") => ({
            description: "",
            relationshipName: "",
            noticesThemInACrowd: () => noticesThem,
            openToAffection: () => ({ value: affection, reason: "" }),
            openToIntimateAffection: () => ({ value: intimateAffection, reason: "" }),
            openToSex: () => ({ value: "no", reason: "" }),
            proneToInitiatingAffection: () => [],
            proneToInitiatingIntimateAffection: () => [],
            proneToInitiatingSex: () => [],
            affectionResponses: () => ({}),
            intimateAffectionResponses: () => ({}),
            sexResponses: () => ({}),
        });

        setup(DE, deUserCharacter, {
            bondChangeNegativityBias: 1,
            strangerNegativityBias: 1,
            neutralInteractionBondChange: 0,
            denyFamilyRomanticInterest: true,
            startsWithStrangersAt: "neutral",
            attractionBias: "none",

            foe_n100_n50: definition(true),
            hostile_n50_n35: definition(true),
            antagonistic_n35_n20: definition(),
            unfriendly_n20_n10: definition(),
            unpleasant_n10_0: definition(),
            acquaintance_0_10: definition(),
            friendly_10_20: definition(true, "maybe"),
            goodFriend_20_35: definition(true, "maybe"),
            closeFriend_35_50: definition(true, "maybe"),
            bestFriend_50_100: definition(true, "maybe"),

            strangerBad_n100_n5: definition(),
            strangerNeutral_n5_5: definition(),
            strangerGood_5_100: definition(),

            abuser_50_100: definition(),
            stalker_35_50: definition(),
            obsessive_20_35: definition(),
            creep_10_20: definition(),
            neutral_0_10: definition(),

            noRomanticInterest_0_10: definition(),
            slightRomanticInterest_10_20: definition(false, "maybe"),
            romanticInterest_20_35: definition(true, "maybe"),
            strongRomanticInterest_35_50: definition(true, "maybe", "maybe"),
            deepInLove_50_100: definition(true, "maybe", "maybe"),

            satanHimself_75_100: definition(),
            pureEvil_50_75: definition(),
            evil_35_50: definition(),
            bad_20_35: definition(),
            mischievous_10_20: definition(),
            good_n10_0: definition(),
            virtuous_n20_n10: definition(),
            aPureSoul_n35_n20: definition(),
            anAngel_n50_n35: definition(),
            incapableOfWrong_n100_n50: definition(),

            totallyIncompetent_n100_n50: definition(),
            deeplyIncompetent_n50_n35: definition(),
            incompetent_n35_n20: definition(),
            mediocre_n20_n10: definition(),
            barelyCompetent_n10_0: definition(),
            somewhatCompetent_10_20: definition(),
            competent_20_35: definition(),
            highlyCompetent_35_50: definition(),
            masterOfTheCraft_50_100: definition(),

            betrayerMasterOfLies_n100_n50: definition(),
            extremelyDeceitful_n50_n35: definition(),
            deceitful_n35_n20: definition(),
            questionable_n20_n10: definition(),
            unreliable_n10_0: definition(),
            trustworthy_10_20: definition(),
            honest_20_35: definition(),
            veryHonest_35_50: definition(),
            incorruptible_50_100: definition(),

            needsSomeProtection_10_20: definition(),
            needsProtection_20_35: definition(),
            needsALotOfProtection_35_50: definition(),
            needsConstantProtection_50_100: definition(),
        });
    },

    setup,
}
