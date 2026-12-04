/**
 * A standard 4 dimensional bond system with a lot of fine tuning, designed for SFW and NSFW characters alike
 */

/**
 * @typedef {Object} FSSIntimateActionReasoning
 * @property {"strongly yes"|"yes"|"strongly no"|"no"|"maybe"} value
 * @property {string} reason
 */

/**
 * @typedef {Object} FSSIntimateActionInfo
 * @property {number} attractionLevel
 * @property {boolean} isFamily
 * @property {boolean} inPublicAroundFamilyOnly
 * @property {boolean} inPublicAroundFriendsOnly
 * @property {boolean} inPublicAroundStrangersOnly
 * @property {boolean} inPrivate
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
 * @property {number} [bondChangeFineTune] Multiplier for bond changes, default 1
 * @property {number} [bondChangeNegativityBias] Multiplier for negative bond changes, default 1.5
 * @property {number} [strangerBreakawayBondWeightAbsolute] Absolute bond weight threshold for strangers to break away, default 10
 * @property {number} [strangerBreakawayTimeMinutes] Time in minutes after which a stranger can break away, default 30
 * @property {number} [strangerNegativeMultiplier] Multiplier for bond changes with strangers when the change is negative, default 1.5
 * @property {number} [strangerPositiveMultiplier] Multiplier for bond changes with strangers when the change is positive, default 1.0
 * @property {number} [neutralInteractionBondChange] number to add on a bond on a neutral interaction, does not apply to anything above bond graduation of unfriendly or friend, it maxes there, default 0.5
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
 * @property {boolean} denyFamilyRomanticInterest
 * @property {"positive" | "neutral" | "negative"} startsWithStrangersAt
 * @property {"light" | "moderate" | "strong"} attractionBias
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

/**
 * @type {Array<[string, number, number, boolean]>}
 */
const RANGES = [
    ["foe_n100_n50", -100, -50, false],
    ["hostile_n50_n35", -50, -35, false],
    ["antagonistic_n35_n20", -35, -20, false],
    ["unfriendly_n20_n10", -20, -10, false],
    ["unpleasant_n10_0", -10, 0, false],
    ["acquaintance_0_10", 0, 10, false],
    ["friendly_10_20", 10, 20, false],
    ["goodFriend_20_35", 20, 35, false],
    ["closeFriend_35_50", 35, 50, false],
    ["bestFriend_50_100", 50, 100, false],
];

/**
 * @type {Array<[string, number, number]>}
 */
const SECOND_RANGES = [
    ["noRomanticInterest_0_10", 0, 10],
    ["slightRomanticInterest_10_20", 10, 20],
    ["romanticInterest_20_35", 20, 35],
    ["strongRomanticInterest_35_50", 35, 50],
    ["deepInLove_50_100", 50, 100],
];

/**
 * @template {FSS4DOptions<PropertyKey, PropertyKey, PropertyKey>} Options
 * @param {DEObject} DE
 * @param {Omit<DECompleteCharacterReference, "id" | "scriptGivenId" | "bonds">} character
 * @param {Options & FSS4DOptions<
 *     FSSOptionActionKeys<Options, "affectionResponses">,
 *     FSSOptionActionKeys<Options, "intimateAffectionResponses">,
 *     FSSOptionActionKeys<Options, "sexResponses">
 * >} options
 * @returns {Omit<DECompleteCharacterReference, "id" | "scriptGivenId">}
 */
function setup(DE, character, options) {
    const forcedCharacterWithBonds = /** @type {Omit<DECompleteCharacterReference, "id" | "scriptGivenId">} */ (character);

    forcedCharacterWithBonds.bondSystem = {
        system: "STANDARD_FULL",
        bondChangeFineTune: options.bondChangeFineTune ?? 1, // Multiplier for bond changes
        bondChangeNegativityBias: options.bondChangeNegativityBias ?? 1.5,
        strangerBreakawayBondWeightAbsolute: options.strangerBreakawayBondWeightAbsolute ?? 10,
        strangerBreakawayTimeMinutes: options.strangerBreakawayTimeMinutes ?? 30,
        strangerNegativeMultiplier: options.strangerNegativeMultiplier ?? 1.5,
        strangerPositiveMultiplier: options.strangerPositiveMultiplier ?? 1.0,
        descriptionGeneralInjection: null,
        romanceGraduation: {
            slight: 10,
            moderate: 20,
            strong: 35,
            veryStrong: 50,
        },
        bondGraduation: {
            foe: -100,
            hostile: -50,
            antagonistic: -35,
            unfriendly: -20,
            unpleasant: -10,
            acquaintance: 0,
            friend: 10,
            goodFriend: 20,
            closeFriend: 35,
            bestFriend: 50,
        },
        acceptableBehaviours: {
            // "affection": {
            //     label: "Affection",
            //     openTo: (bond, char, other) => {
            //         return {
            //             value: "not",
            //             reason: "",
            //         }
            //     },
            //     proneToInitiating: {
            //         probability: (bond, char, other) => 0,
            //         actions: (bond, char, other) => [],
            //     },
            //     responsesTo: (bond, char, other) => ([]),
            // },
        },
        firstImpressions: {
            baseline: {
                bond: 0,
                competence: 0,
                creep: 0,
                maliciousness: 0,
                romance: 0,
                stranger: options.startsWithStrangersAt === "positive" ? 10 : options.startsWithStrangersAt === "negative" ? -10 : 0,
                trust: 0,
            },
            modifiers: [
                {
                    shift: (bond, char, other) => {
                        const attraction = DE.utils.bonds.isAttractedToWithLevel(char, other);
                        if (!attraction) return bond;
                        if (attraction === "moderate" || attraction === "slight") {
                            bond.trust += 5;
                            bond.competence += 5;
                            bond.romance += 2.5;
                        }
                        if (attraction === "strong") {
                            bond.trust += 10;
                            bond.competence += 10;
                            bond.romance += 5;
                        }
                    }
                }
            ],
        },
        neutralInteractionBondChange: options.neutralInteractionBondChange ?? 0.5, // number to add on a bond on a neutral interaction, does not apply to anything above bond graduation of unfriendly or friend, it maxes there
    };

    {
        const standardForm = options.type === "4d_creepy" ? convertCreepyOptionsToStandardOptions(options) : options;

        for (const [bondName, min, max, isStranger] of RANGES) {
            for (const [secondaryBondName, secondaryMin, secondaryMax] of SECOND_RANGES) {

                /**
                 * @type {FSSByFamilyTie}
                 */
                const secondRangeRule =
                    // @ts-ignore
                    standardForm[bondName][secondaryBondName]

                for (const familyStatus of (isStranger ? ["nonFamily"] : ["nonFamily", "family"])) {
                    /**
                     * @type {FSSBase}
                     */
                    const baseRule = isStranger ?
                        // Strangers have no family sub-layer: the romantic-interest
                        // level is itself the rule. A romantic-interest level the
                        // character is not capable of is emitted as an empty object,
                        // which we treat as missing so the fallback below extends the
                        // previous (lower) level to cover it — the same way missing
                        // non-family relationship levels are handled.
                        // @ts-ignore
                        (secondRangeRule && Object.keys(secondRangeRule).length > 0 ? secondRangeRule : null) :
                        // @ts-ignore
                        secondRangeRule && secondRangeRule[familyStatus];

                    if (!baseRule) {
                        const lastSameFamilyRuleAddedArray = forcedCharacterWithBonds.bonds.declarations.filter(d => d.familyBond === (familyStatus === "family") && d.minBondLevel === min && d.maxBondLevel === max && d.strangerBond === isStranger);
                        const lastSameFamilyRuleAdded = lastSameFamilyRuleAddedArray.length > 0 ? lastSameFamilyRuleAddedArray[lastSameFamilyRuleAddedArray.length - 1] : null;

                        if (lastSameFamilyRuleAdded) {
                            lastSameFamilyRuleAdded.max2BondLevel = Math.max(lastSameFamilyRuleAdded.max2BondLevel, secondaryMax);
                        } else {
                            throw new Error(`Missing bond definition for ${bondName} ${secondaryBondName} ${familyStatus}, and could not find a previous rule to copy from`);
                        }

                        continue;
                    }

                    forcedCharacterWithBonds.bonds.declarations.push({
                        name: `${options.type}_${bondName}_${secondaryBondName}_${isStranger ? "stranger" : "non_stranger"}_${familyStatus}`,
                        description: baseRule.description,
                        relationshipName: baseRule.relationshipName,
                        minBondLevel: min,
                        maxBondLevel: max,
                        min2BondLevel: secondaryMin,
                        max2BondLevel: secondaryMax,
                        strangerBond: isStranger,
                        familyBond: familyStatus === "family",
                        generalCharacterDescriptionInjection: baseRule.generalCharacterDescriptionInjection,
                        descriptionSurroundingNonConversing: baseRule.descriptionSurroundingNonConversing,
                        descriptionNotSurrounding: baseRule.descriptionNotSurrounding,
                        descriptionSurroundingDead: baseRule.descriptionSurroundingDead,
                        descriptionNonSurroundingDead: baseRule.descriptionNonSurroundingDead,
                        intimacy: {
                            openToAffection: baseRule.openToAffection,
                            openToIntimateAffection: baseRule.openToIntimateAffection,
                            openToSex: baseRule.openToSex,
                            proneToInitiatingAffection: baseRule.proneToInitiatingAffection,
                            proneToInitiatingIntimateAffection: baseRule.proneToInitiatingIntimateAffection,
                            proneToInitiatingSex: baseRule.proneToInitiatingSex,
                            openToAffectionResponses: baseRule.openToAffectionResponses,
                            openToIntimateAffectionResponses: baseRule.openToIntimateAffectionResponses,
                            openToSexResponses: baseRule.openToSexResponses,
                        },
                    });
                }
            }
        }
    }

    return forcedCharacterWithBonds;
}

engine.exports = {
    type: "misc",
    description: "A complex 4 dimensional bond system with a lot of fine tuning, designed for SFW and NSFW characters alike.",
    exposeProperties: {},
    language: "*",

    onWorldInitialized(DE) {
        const deUserCharacter = DE.user && DE.characters[DE.user];
        if (!deUserCharacter || deUserCharacter.bonds.system !== "UNKNOWN") return;

        // Track relationships without assigning the player's feelings, labels or actions.
        /** @returns {DEOpenToSocialResponse} */
        const noAutomaticIntimacy = () => ({
            value: "not",
            reason: "",
            bondChangeEngaged: { primary: 0, secondary: 0 },
        });
        /** @returns {FSSBase} */
        const neutralRule = () => ({
            description: "",
            relationshipName: "",
            openToAffection: noAutomaticIntimacy,
            openToIntimateAffection: noAutomaticIntimacy,
            openToSex: noAutomaticIntimacy,
            proneToInitiatingAffection: { probability: () => 0, actions: [] },
            proneToInitiatingIntimateAffection: { probability: () => 0, actions: [] },
            proneToInitiatingSex: { probability: () => 0, actions: [] },
            openToAffectionResponses: [],
            openToIntimateAffectionResponses: [],
            openToSexResponses: [],
        });

        const definitions = Object.fromEntries(RANGES.map(([name, , , isStranger]) => [
            name,
            Object.fromEntries(SECOND_RANGES.map(([secondaryName]) => [
                secondaryName,
                isStranger ? neutralRule() : { family: neutralRule(), nonFamily: neutralRule() },
            ])),
        ]));

        setup(DE, deUserCharacter, /** @type {FSS4DOptions<never, never, never>} */ ({
            ...definitions,
            type: "4d_standard",
            familyCreepy: true,
            bondChangeFineTune: 1,
            bondChangeNegativityBias: 1,
            strangerBreakawayBondWeightAbsolute: 10,
            strangerBreakawayTimeMinutes: 30,
            strangerNegativeMultiplier: 1,
            strangerPositiveMultiplier: 1,
            neutralInteractionBondChange: 0,
            totalStrangersBondDescription: "",
        }));
    },

    setup,
}
