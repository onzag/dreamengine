/**
 * A standard 4 dimensional bond system with a lot of fine tuning, designed for SFW and NSFW characters alike
 */

/**
 * @typedef {Object} FSSOpenToActionReasoning
 * @property {"strongly yes"|"yes"|"strongly no"|"no"|"maybe"} open
 * @property {string|null} reason
 * @property {string|null} elaborate
 * @property {Array<string|{tag: string, reason: string}>|null} [openTo]
 * @property {Array<string|{tag: string, reason: string}>|null} [notOpenTo]
 */

/**
 * @typedef {Object} FSSIntimateActionInfo
 * @property {"slight" | "moderate" | "strong" | "none"} attractionLevel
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
 * @typedef {Object} FSSDefinition
 * @property {DEStringTemplateCharAndOther} description
 * @property {(info: FSSIntimateActionInfo) => boolean} noticesThemInACrowd
 * @property {(info: FSSIntimateActionInfo) => FSSOpenToActionReasoning} openToSocialInteractions
 * @property {(info: FSSIntimateActionInfo) => FSSOpenToActionReasoning} openToAffection
 * @property {(info: FSSIntimateActionInfo) => FSSOpenToActionReasoning} openToIntimateAffection
 * @property {(info: FSSIntimateActionInfo) => FSSOpenToActionReasoning} openToSex
 * @property {(info: FSSIntimateActionInfo) => DESocialAction[]} proneToInitiatingSocialInteractions
 * @property {(info: FSSIntimateActionInfo) => DESocialAction[]} proneToInitiatingAffection
 * @property {(info: FSSIntimateActionInfo) => DESocialAction[]} proneToInitiatingIntimateAffection
 * @property {(info: FSSIntimateActionInfo) => DESocialAction[]} proneToInitiatingSex
 * @property {string} [relationshipName]
 */

/**
 * @typedef {{
 *     bond: Record<
 *           "acquaintance_0_10"
 *         | "friendly_10_20"
 *         | "goodFriend_20_35"
 *         | "closeFriend_35_50"
 *         | "bestFriend_50_100"
 *         | "foe_n100_n50"
 *         | "hostile_n50_n35"
 *         | "antagonistic_n35_n20"
 *         | "unfriendly_n20_n10"
 *         | "unpleasant_n10_0",
 *         FSSDefinition
 *     >,
 *     competence: Record<
 *           "neutral_0_10"
 *         | "somewhatCompetent_10_20"
 *         | "competent_20_35"
 *         | "highlyCompetent_35_50"
 *         | "masterOfTheCraft_50_100"
 *         | "totallyIncompetent_n100_n50"
 *         | "deeplyIncompetent_n50_n35"
 *         | "incompetent_n35_n20"
 *         | "mediocre_n20_n10"
 *         | "barelyCompetent_n10_0",
 *         FSSDefinition
 *     >,
 *     creep: Record<
 *           "neutral_0_10"
 *         | "creep_10_20"
 *         | "obsessive_20_35"
 *         | "stalker_35_50"
 *         | "abuser_50_100",
 *         FSSDefinition
 *     >,
 *     maliciousness: Record<
 *           "neutral_0_10"
 *         | "mischievous_10_20"
 *         | "bad_20_35"
 *         | "evil_35_50"
 *         | "pureEvil_50_75"
 *         | "satanHimself_75_100"
 *         | "incapableOfWrong_n100_n50"
 *         | "anAngel_n50_n35"
 *         | "aPureSoul_n35_n20"
 *         | "virtuous_n20_n10"
 *         | "good_n10_0",
 *         FSSDefinition
 *     >,
 *     romance: Record<
 *           "noRomanticInterest_0_10"
 *         | "slightRomanticInterest_10_20"
 *         | "romanticInterest_20_35"
 *         | "strongRomanticInterest_35_50"
 *         | "deepInLove_50_100",
 *         FSSDefinition
 *     >,
 *     stranger: Record<
 *           "strangerNeutral_n5_5"
 *         | "strangerGood_5_100"
 *         | "strangerBad_n100_n5",
 *         FSSDefinition
 *     >,
 *     trust: Record<
 *           "neutral_0_10"
 *         | "trustworthy_10_20"
 *         | "honest_20_35"
 *         | "veryHonest_35_50"
 *         | "incorruptible_50_100"
 *         | "betrayerMasterOfLies_n100_n50"
 *         | "extremelyDeceitful_n50_n35"
 *         | "deceitful_n35_n20"
 *         | "questionable_n20_n10"
 *         | "unreliable_n10_0",
 *         FSSDefinition
 *     >,
 *     caretaker: Record<
 *           "neutral_0_10"
 *         | "needsSomeProtection_10_20"
 *         | "needsProtection_20_35"
 *         | "needsALotOfProtection_35_50"
 *         | "needsConstantProtection_50_100",
 *         FSSDefinition
 *     >,
 * }} FSSRangeOptions
 */

/**
 * @typedef {FSSRangeOptions & {
 *     negativityBiasMultiplier?: number,
 *     positivityBiasMultiplier?: number,
 *     denyFamilyRomanticInterest: boolean,
 *     startsWithStrangersAt: "positive" | "neutral" | "negative",
 *     attractionBias: "none" | "light" | "moderate" | "strong",
 *     forgetThresholdOnceDays?: number,
 *     forgetThresholdSometimesDays?: number,
 *     forgetThresholdOftenDays?: number,
 *     forgetThresholdAllTheTimeDays?: number,
 * }} FSSOptions
 */

/**
 * @typedef {Object} FSSShiftDigest
 * @property {"once" | "twice" | "three times" | "sometimes" | "often" | "all the time"} recurrence
 * @property {"in the present" | "a day ago" | "two days ago" | "three days ago" | "in the past"} timing
 */

/**
 * @param {DE} DE
 * @param {Array<{
 *     reason: string;
 *     time: DETimeDescription;
 * }>} accumulatedShifts
 * @param {number} forgetThresholdOnceDays
 * @param {number} forgetThresholdSometimesDays
 * @param {number} forgetThresholdOftenDays
 * @param {number} forgetThresholdAllTheTimeDays
 * @returns {Record<string, FSSShiftDigest>}
 */
function processAccumulatedShiftIntoDigestibleInformation(DE, accumulatedShifts, forgetThresholdOnceDays, forgetThresholdSometimesDays, forgetThresholdOftenDays, forgetThresholdAllTheTimeDays) {
    /** @type {Map<string, {count: number, lastTime: number}>} */
    const occurrences = new Map();
    for (const shift of accumulatedShifts) {
        const reason = shift.reason.trim().toLowerCase().normalize().replace(/\s+/gu, " ");
        if (!reason) continue;

        const existing = occurrences.get(reason);
        if (existing) {
            existing.count++;
            existing.lastTime = Math.max(existing.lastTime, shift.time.time);
        } else {
            occurrences.set(reason, { count: 1, lastTime: shift.time.time });
        }
    }

    /** @type {ReturnType<typeof processAccumulatedShiftIntoDigestibleInformation>} */
    const digest = Object.create(null);
    const exactCounts = /** @type {const} */ (["once", "twice", "three times"]);
    const recentTiming = /** @type {const} */ (["in the present", "a day ago", "two days ago", "three days ago"]);
    for (const [reason, { count, lastTime }] of occurrences) {
        /** @type {typeof digest[string]["recurrence"]} */
        let recurrence;
        let thresholdDays;
        if (count < 10) {
            recurrence = exactCounts[count - 1] ?? "sometimes";
            thresholdDays = count === 1 ? forgetThresholdOnceDays : forgetThresholdSometimesDays;
        } else if (count <= 20) {
            recurrence = "often";
            thresholdDays = forgetThresholdOftenDays;
        } else {
            recurrence = "all the time";
            thresholdDays = forgetThresholdAllTheTimeDays;
        }

        const ageDays = (DE.currentTime.time - lastTime) / (24 * 60 * 60 * 1000);
        if (ageDays > thresholdDays) continue;
        const wholeDays = Math.max(0, Math.floor(ageDays));
        digest[reason] = { recurrence, timing: recentTiming[wholeDays] ?? "in the past" };
    }
    return digest;
}

/**
 * 
 * @param {DEObject} DE 
 * @param {string} characterId
 * @param {string|null} knownBondName
 * @param {Record<string, string>} bondMatrixValues
 * @returns {Promise<Record<string, string>>}
 */
async function rewriteMatrixWithKnownBondName(DE, characterId, knownBondName, bondMatrixValues) {
    if (!knownBondName) return bondMatrixValues;

    const newMatrix = {...bondMatrixValues}
    for (const [dimension, value] of Object.entries(bondMatrixValues)) {
        const parsedValue = await DE.utils.narrationAndDialogue.parseNarration(value, null);
        let needsRewrite = false;
        for (const v of parsedValue) {
            if (typeof v !== "string" && v.identifiers.includes(characterId) && v.identifiers.length === 1 && v.text !== knownBondName) {
                v.text = knownBondName;
                needsRewrite = true;
            }
        }
        if (needsRewrite) {
            newMatrix[dimension] = DE.utils.narrationAndDialogue.renderNarration(parsedValue);
        }
    }
    return newMatrix;
}

/**
 * 
 * @param {Record<string, FSSShiftDigest>} a 
 * @param {Record<string, FSSShiftDigest>} b 
 * @returns {boolean}
 */
function checkDigestibleInformationForEquality(a, b) {
    return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key =>
        a[key].recurrence === b[key].recurrence &&
        a[key].timing === b[key].timing
    );
}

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

const WEIGHTS = {
    "strongly no": -2,
    no: -1,
    maybe: 0,
    yes: 1,
    "strongly yes": 2,
};

/**
 * @param {FSSOpenToActionReasoning[]} responses
 * @returns {DEOpenToSocialResponse}
 */
function summarizeResponses(responses) {
    const score = responses.reduce((total, response) => total + WEIGHTS[response.open], 0);
    // A zero score with at least one response reflects tentative openness.
    const value = score < -1.25 ? "strongly not"
        : responses.length === 0 || score < 0 ? "not"
            : score === 0 ? "slight"
                : score === 1 ? "moderate"
                    : "very";

    const isPositive = score >= 0;
    /**
     * @type {string[]}
     */
    const reasons = [];
    /**
     * @type {string[]}
     */
    const elaborations = [];
    const sides = /** @type {const} */ (["openTo", "notOpenTo"]);
    /** @type {Map<string, Record<typeof sides[number], { count: number, reasons: string[] }>>} */
    const votesByTag = new Map();

    for (const response of responses) {
        // discard responses that don't match the overall stance, since they are likely outliers
        if ((WEIGHTS[response.open] >= 0) !== isPositive) continue;

        const reason = response.reason?.trim();
        if (reason) reasons.push(reason);

        const elaborate = response.elaborate?.trim();
        if (elaborate) elaborations.push(elaborate);

        for (const side of sides) {
            for (const entry of response[side] ?? []) {
                const tag = (typeof entry === "string" ? entry : entry.tag).trim();
                if (!tag) continue;

                let votes = votesByTag.get(tag);
                if (!votes) {
                    votes = {
                        openTo: { count: 0, reasons: [] },
                        notOpenTo: { count: 0, reasons: [] },
                    };
                    votesByTag.set(tag, votes);
                }

                votes[side].count++;
                const tagReason = typeof entry === "string" ? "" : entry.reason?.trim();
                if (tagReason) votes[side].reasons.push(tagReason);
            }
        }
    }

    /**
     * @type {{ openTo: string[], notOpenTo: string[] }}
     */
    const tags = {
        openTo: [],
        notOpenTo: []
    };
    for (const [tag, votes] of votesByTag) {
        const side = votes.openTo.count > votes.notOpenTo.count ? "openTo" : "notOpenTo";
        const tagReasons = dedupeReasons(votes[side].reasons).join(", ");
        tags[side].push(tagReasons ? `${tag} (${tagReasons})` : tag);
    }

    const elaborate = [];
    if (tags.openTo.length) elaborate.push(`open to: ${tags.openTo.join(", ")}`);
    if (tags.notOpenTo.length) elaborate.push(`not open to: ${tags.notOpenTo.join(", ")}`);
    return { value, reason: dedupeReasons(reasons).join(", "), elaborate: elaborations.concat(elaborate).join(". ") };
}

/**
 * 
 * @param {string[]} reasons
 */
function dedupeReasons(reasons) {
    return reasons.filter((reason, index) => {
        const alreadyFound = reasons.findIndex(r => r.toLowerCase() === reason.toLowerCase());
        return alreadyFound === index;
    });
}

/**
 * @param {DEObject} DE
 * @param {Omit<DECompleteCharacterReference, "id" | "scriptGivenId" | "bondSystem">} character
 * @param {FSSOptions} options
 * @returns {Omit<DECompleteCharacterReference, "id" | "scriptGivenId">}
 */
function setup(DE, character, options) {
    const forcedCharacterWithBonds = /** @type {Omit<DECompleteCharacterReference, "id" | "scriptGivenId">} */ (character);

    /**
     * @param {keyof typeof RANGES} dimension
     * @param {number} value
     * @returns {FSSDefinition | undefined}
     */
    function findDefinition(dimension, value) {
        const range = RANGES[dimension].find(([, min, max]) => value >= min && value <= max);
        if (!range) return undefined;
        const [key] = range;
        const definitions = /** @type {Record<string, FSSDefinition> | undefined} */ (options[dimension]);
        // Flat options are still accepted by scripts authored before ranges were grouped.
        return definitions ? definitions[key] : Reflect.get(/** @type {object} */(options), key);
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

    /**
     * @param {string} label
     * @param {"openToSocialInteractions" | "openToAffection" | "openToIntimateAffection" | "openToSex"} openness
     * @param {"proneToInitiatingSocialInteractions" | "proneToInitiatingAffection" | "proneToInitiatingIntimateAffection" | "proneToInitiatingSex"} initiation
     * @returns {DEBondAcceptableBehavioursDeclaration}
     */
    function createAcceptableBehaviour(label, openness, initiation) {
        return {
            label,
            openTo: (bond, char, other) => {
                const info = getIntimateActionInfo(char, other);
                const responses = [];
                for (const definition of activeDefinitions(bond.bondValue)) {
                    const response = definition[openness]?.(info);
                    if (response) responses.push(response);
                }
                return summarizeResponses(responses);
            },
            proneToInitiating: {
                actions: (bond, char, other) => {
                    const info = getIntimateActionInfo(char, other);
                    const actions = [];
                    for (const definition of activeDefinitions(bond.bondValue)) {
                        actions.push(...(definition[initiation]?.(info) ?? []));
                    }
                    return actions;
                },
            },
        };
    }

    forcedCharacterWithBonds.bondSystem = {
        fineTune: 1,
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
        rankRelationship: (bond, observer, target) => {
            if (bond.isStranger) {
                return Math.abs(bond.stranger) + Math.abs(bond.romance) + Math.abs(bond.creep) + Math.abs(bond.trust);
            }
            return Math.abs(bond.bond) + Math.abs(bond.romance) + Math.abs(bond.creep) + Math.abs(bond.trust);
        },
        bondGraduation: (bond) => {
            if (bond.is_stranger) {
                if (bond.stranger < -5) return "strangerBad";
                if (bond.stranger < 5) return "strangerNeutral";
                return "strangerGood";
            }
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
        isStranger: (bond) => bond.isStranger > 0,
        matrix: {
            bond: {
                template: (info) => describeRange("bond", info),
                tracks: "positive",
                tunable: true,
                max: 100,
                min: -100,
            },
            competence: {
                template: (info) => describeRange("competence", info),
                tracks: "neutral",
                tunable: true,
                max: 100,
                min: -100,
            },
            creep: {
                template: (info) => describeRange("creep", info),
                tracks: "negative",
                tunable: true,
                max: 100,
                min: 0,
            },
            maliciousness: {
                template: (info) => describeRange("maliciousness", info),
                tracks: "neutral",
                tunable: true,
                max: 100,
                min: -100,
            },
            romance: {
                template: (info) => describeRange("romance", info),
                tracks: "positive",
                tunable: true,
                max: 100,
                min: 0,
            },
            stranger: {
                template: (info) => describeRange("stranger", info),
                tracks: "positive",
                tunable: true,
                max: 100,
                min: -100,
            },
            isStranger: {
                template: null,
                tracks: "neutral",
                tunable: false,
                max: 1,
                min: 0,
            },
            trust: {
                template: (info) => describeRange("trust", info),
                tracks: "positive",
                tunable: true,
                max: 100,
                min: -100,
            },
            caretaker: {
                template: (info) => describeRange("caretaker", info),
                tracks: "neutral",
                tunable: true,
                max: 100,
                min: -100,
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
            "social interactions": createAcceptableBehaviour(
                "Social interactions", "openToSocialInteractions", "proneToInitiatingSocialInteractions",
            ),
            affection: createAcceptableBehaviour(
                "Affection", "openToAffection", "proneToInitiatingAffection",
            ),
            "intimate affection": createAcceptableBehaviour(
                "Intimate affection", "openToIntimateAffection", "proneToInitiatingIntimateAffection",
            ),
            sex: createAcceptableBehaviour(
                "Sex", "openToSex", "proneToInitiatingSex",
            ),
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
        establishMemorability: (bond, info) => {
            // factors that affect memory scoring
            const targetChar = info.other;
            const targetState = DE.stateFor[targetChar.id];
            const observerChar = info.char;
            const observerState = DE.stateFor[observerChar.id];

            // conversation gives 2 point
            let max = 0;
            const isCharacterInConversationWithObserver = (targetState.conversationId && observerState.conversationId && targetState.conversationId === observerState.conversationId) ? 2 : 0;
            max += 2;
            // bond level (positive or negative) gives 1 point depending on how powerful it is
            const bondLevelAbsolute = (Math.abs(bond.bondValue.is_stranger ? bond.bondValue.stranger : bond.bondValue.bond) / 100) * 2;
            max += 2;
            // non stranger factor adds another point
            const strangerFactor = bond ? (bond.bondValue.is_stranger ? 0 : 1) : 0;
            max += 1;
            // being in the same exact slot gives a point too
            const sameSlot = (targetState.location === observerState.location && targetState.locationSlot === observerState.locationSlot) ? 1 : 0;
            max += 1;
            // them being attractive gives a point
            const isAttractive = (DE.utils.bonds.isAttractedToWithLevelAsNumber(observerChar, targetChar) / 3);
            max += 1;

            // memorability score from 0 to 2, the range allows itself to be exceeded by double the max
            // these half points added by the message count do not count towards the max, they are just a bonus for being mentioned in the conversation
            const memorability = (isCharacterInConversationWithObserver + bondLevelAbsolute + strangerFactor +
                sameSlot + isAttractive) / max;

            return [memorability, Math.max(info.mentionedNTimesInLastMessage * 0.5, 1)];
        },
        writeBond: async (bond, char, other) => {
            DE.state["FFS_system"] = DE.state["FFS_system"] || {};
            DE.state["FFS_system"][char.id] = DE.state["FFS_system"][char.id] || {};
            DE.state["FFS_system"][char.id][other.id] = DE.state["FFS_system"][char.id][other.id] || {
                lastWrittenBond: null,
            };

            const existingBond = DE.bonds[char.id]?.list.find(entry => entry.towards === other.id);

            const lastWrittenBond = DE.state["FFS_system"][char.id][other.id].lastWrittenBond || {
                matrixValues: {},
                accumulatedShifts: [],
                accumulatedLearnings: [],
                attraction: "",
                all: "",
                overview: "",
            };
            const oldBondMatrixValues = await rewriteMatrixWithKnownBondName(
                DE,
                char.id,
                existingBond?.knowsAs.find(entry => entry.primary)?.name || null,
                lastWrittenBond.matrixValues ?? {},
            );

            /**
             * @type {Record<string, string>}
             */
            const newBondMatrixValues = {};
            for (const dimension of Object.keys(char.bondSystem.matrix)) {
                if (dimension === "isStranger" || dimension === "stranger") {
                    continue;
                }
                const actualDimension = bond.bondValue.isStranger && dimension === "bond" ? "stranger" : dimension;
                if (!char.bondSystem.matrix[actualDimension].template) {
                    continue;
                }
                if (typeof char.bondSystem.matrix[actualDimension].template === "string") {
                    newBondMatrixValues[actualDimension] = char.bondSystem.matrix[actualDimension].template;
                } else {
                    const otherFamilyRelation = bond.seesAsFamilyRelation;
                    const relationship = bond.relationshipNameOverride || (char.bondSystem.relationshipName ? await char.bondSystem.relationshipName(bond.bondValue, char, other) : null);
                    newBondMatrixValues[actualDimension] = (await char.bondSystem.matrix[actualDimension].template({
                        char,
                        other,
                        value: bond.bondValue[actualDimension],
                        otherFamilyRelation,
                        otherRelationship: relationship,
                    })).trim();
                }
            }

            const newAccumulatedShifts = processAccumulatedShiftIntoDigestibleInformation(DE, bond.accumulatedShifts,
                options.forgetThresholdOnceDays ?? 14, options.forgetThresholdSometimesDays ?? 30, options.forgetThresholdOftenDays ?? 90, options.forgetThresholdAllTheTimeDays ?? 365);

            /**
             * @type {typeof newAccumulatedShifts}
             */
            const oldAccumulatedShifts = lastWrittenBond.accumulatedShifts ?? [];

            /**
             * @type {typeof bond.accumulatedLearnings}
             */
            const oldAccumulatedLearnings = lastWrittenBond.accumulatedLearnings ?? [];

            /**
             * @type {typeof bond.accumulatedLearnings}
             */
            const addedAccumulatedLearnings = [];

            for (const learning of bond.accumulatedLearnings) {
                if (!oldAccumulatedLearnings.find(oldLearning => oldLearning.claimAboutOther === learning.claimAboutOther && oldLearning.time === learning.time)) {
                    addedAccumulatedLearnings.push(learning);
                }
            }

            const oldAttraction = lastWrittenBond.attraction ?? "";
            const newAttraction = DE.utils.bonds.isAttractedToWithReasoning(char, other).reasoning;

            const differs = Object.keys(newBondMatrixValues).some(dimension =>
                newBondMatrixValues[dimension] !== oldBondMatrixValues[dimension]) ||
                oldAttraction !== newAttraction ||
                !checkDigestibleInformationForEquality(newAccumulatedShifts, oldAccumulatedShifts) ||
                addedAccumulatedLearnings.length > 0;

            if (differs) {
                /**
                 * @type {Array<string|null>}
                 */
                const includeMore = [
                    "# " + DE.utils.templates.formatCharacterName(other, char) + " current external description:\n\n" + DE.utils.characterInfo.getExternalDescriptionOfCharacter(other, char, true, true),
                ];

                /**
                 * @type {string | null}
                 */
                let currentRelationship = null;
                if (lastWrittenBond.overview) {
                    currentRelationship = "# Old relationship summary (the relationship you should update, what is necessary to reflect the new information):\n\n" + lastWrittenBond.overview;
                }

                includeMore.push(currentRelationship);

                const newInfo = "# What's new (this is what you should focus on to write the relationship summary):";
                includeMore.push(newInfo);

                /**
                 * @type {Array<string>}
                 */
                const listOfChanges = [];

                if (oldAttraction !== newAttraction) {
                    listOfChanges.push("- " + newAttraction);
                }

                for (const [reason, shift] of Object.entries(newAccumulatedShifts)) {
                    if (!oldAccumulatedShifts[reason] || oldAccumulatedShifts[reason].recurrence !== shift.recurrence || oldAccumulatedShifts[reason].timing !== shift.timing) {
                        const recurrenceChanged = oldAccumulatedShifts[reason] && oldAccumulatedShifts[reason].recurrence !== shift.recurrence;
                        const timingChanged = oldAccumulatedShifts[reason] && oldAccumulatedShifts[reason].timing !== shift.timing;
                        listOfChanges.push("- " + shift.recurrence + (recurrenceChanged ? " (previously: " + oldAccumulatedShifts[reason].recurrence + ")" : "") + ", " + shift.timing + (timingChanged ? " (previously: " + oldAccumulatedShifts[reason].timing + ")" : "") + ", " + reason);
                    }
                }

                for (const learning of addedAccumulatedLearnings) {
                    listOfChanges.push("- " + DE.utils.templates.formatCharacterName(other, char, {type: "definite"}) + ": " + learning.claimAboutOther);
                }

                for (const dimension of Object.keys(newBondMatrixValues)) {
                    if (newBondMatrixValues[dimension] !== oldBondMatrixValues[dimension]) {
                        listOfChanges.push("- " + dimension + ": " + newBondMatrixValues[dimension]);
                    }
                }

                includeMore.push(listOfChanges.join("\n"));

                const questionAgent = await DE.utils.ai.runQuestioningAgentOnCharacter(
                    "You are a relationship analyst that will analyze the relationship between the character " + DE.utils.templates.formatCharacterName(char, char) + " and " + DE.utils.templates.formatCharacterName(other, char, {type: "definite"}) + ". " +
                    "You will be given information about their relationship, and you will write a summary of the relationship from the point of view of " + DE.utils.templates.formatCharacterName(char, char) + " and how they see and perceive " + DE.utils.templates.formatCharacterName(other, char, {type: "definite"}) + ". " +
                    "Make sure to write the correct format for character identities with the <id:name> format.",
                    char,
                    {
                        addStory: "none",
                        includeExternalDescription: true,
                        includeInternalDescription: true,
                        includeLikesAndDislikes: true,
                        includeMore: includeMore.filter((v) => v !== null),
                    },
                );

                // TODO
                // First ask if the bond might remain unchanged.
                // Otherwise request for a bond update for the summary.

                throw new Error("TODO: implement bond writing");
            }

            return {
                all: lastWrittenBond.all,
                overview: lastWrittenBond.overview,
            };
        },
    };

    // TODO add triggers for FSS

    return forcedCharacterWithBonds;
}

engine.exports = {
    type: "misc",
    description: "A complex 10 dimensional bond system with a lot of fine tuning.",
    exposeProperties: {},
    language: "en",

    onWorldInitialized(DE) {
        const deUserCharacter = DE.user && DE.characters[DE.user];
        if (!deUserCharacter || deUserCharacter.bondSystem.system !== "UNKNOWN") return;

        /**
         * @param {boolean} [noticesThem]
         * @param {FSSOpenToActionReasoning["open"]} [affection]
         * @param {FSSOpenToActionReasoning["open"]} [intimateAffection]
         * @returns {FSSDefinition}
         */
        const definition = (noticesThem = false, affection = "no", intimateAffection = "no") => ({
            description: "",
            relationshipName: "",
            noticesThemInACrowd: () => noticesThem,
            openToAffection: () => ({ open: affection, reason: "", elaborate: null }),
            openToIntimateAffection: () => ({ open: intimateAffection, reason: "", elaborate: null }),
            openToSex: () => ({ open: "no", reason: "", elaborate: null }),
            openToSocialInteractions: () => ({ open: "no", reason: "", elaborate: null }),
            proneToInitiatingSocialInteractions: () => [],
            proneToInitiatingAffection: () => [],
            proneToInitiatingIntimateAffection: () => [],
            proneToInitiatingSex: () => [],
        });

        setup(DE, deUserCharacter, {
            denyFamilyRomanticInterest: true,
            startsWithStrangersAt: "neutral",
            attractionBias: "none",

            bond: {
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
            },

            stranger: {
                strangerBad_n100_n5: definition(),
                strangerNeutral_n5_5: definition(),
                strangerGood_5_100: definition(),
            },

            creep: {
                neutral_0_10: definition(),
                abuser_50_100: definition(),
                stalker_35_50: definition(),
                obsessive_20_35: definition(),
                creep_10_20: definition(),
            },

            competence: {
                neutral_0_10: definition(),
                totallyIncompetent_n100_n50: definition(),
                deeplyIncompetent_n50_n35: definition(),
                incompetent_n35_n20: definition(),
                mediocre_n20_n10: definition(),
                barelyCompetent_n10_0: definition(),
                somewhatCompetent_10_20: definition(),
                competent_20_35: definition(),
                highlyCompetent_35_50: definition(),
                masterOfTheCraft_50_100: definition(),
            },

            romance: {
                noRomanticInterest_0_10: definition(),
                slightRomanticInterest_10_20: definition(false, "maybe"),
                romanticInterest_20_35: definition(true, "maybe"),
                strongRomanticInterest_35_50: definition(true, "maybe", "maybe"),
                deepInLove_50_100: definition(true, "maybe", "maybe"),
            },

            maliciousness: {
                neutral_0_10: definition(),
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
            },

            trust: {
                neutral_0_10: definition(),
                betrayerMasterOfLies_n100_n50: definition(),
                extremelyDeceitful_n50_n35: definition(),
                deceitful_n35_n20: definition(),
                questionable_n20_n10: definition(),
                unreliable_n10_0: definition(),
                trustworthy_10_20: definition(),
                honest_20_35: definition(),
                veryHonest_35_50: definition(),
                incorruptible_50_100: definition(),
            },

            caretaker: {
                neutral_0_10: definition(),
                needsSomeProtection_10_20: definition(),
                needsProtection_20_35: definition(),
                needsALotOfProtection_35_50: definition(),
                needsConstantProtection_50_100: definition(),
            },
        });
    },

    setup,
}
