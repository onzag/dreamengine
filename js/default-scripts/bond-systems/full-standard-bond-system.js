/**
 * A standard 10 dimensional bond system with a lot of fine tuning, designed for SFW and NSFW characters alike
 * 
 * // TODO maybe add admiration, respect, leadership, fear, etc...
 * // TODO this does not have any triggers
 */

/**
 * @typedef {Object} FSSOpenToActionReasoning
 * @property {"strongly yes"|"yes"|"strongly not"|"no"|"maybe"} open
 * @property {string|null} reason
 * @property {string|null} elaborate
 * @property {Array<string|{tag: string, reason: string}>|null} [openTo]
 * @property {Array<string|{tag: string, reason: string}>|null} [notOpenTo]
 */

/**
 * @typedef {Object} FSSSocialActionInfo
 * @property {"slight" | "moderate" | "strong" | "none"} attractionLevel
 * @property {boolean} isFamily
 * @property {boolean} inPublicAroundFamily
 * @property {boolean} inPublicAroundFriends
 * @property {boolean} inPublicAroundStrangers
 * @property {boolean} inPublicAroundFoes
 * @property {boolean} inPrivateAloneTogether
 * @property {boolean} inPublicAloneTogether
 * @property {boolean} believesDead
 * @property {boolean} believesDeadInPresenceOfTheBody
 * @property {DECompleteCharacterReference} char
 * @property {DECompleteCharacterReference} other
 */

/**
 * @typedef {Object} FSSDescriptionComplex
 * @property {DEStringTemplateCharAndOther} general
 * @property {DEStringTemplateCharAndOther} believesDead
 * @property {DEStringTemplateCharAndOther} [believesDeadInPresenceOfTheBody]
 * @property {DEStringTemplateCharAndOther} [inPublicAroundFamily]
 * @property {DEStringTemplateCharAndOther} [inPublicAroundFriends]
 * @property {DEStringTemplateCharAndOther} [inPublicAroundStrangers]
 * @property {DEStringTemplateCharAndOther} [inPrivateAloneTogether]
 * @property {DEStringTemplateCharAndOther} [inPublicAloneTogether]
 * @property {DEStringTemplateCharAndOther} [inPublicAroundFoes]
 */

/**
 * @typedef {Object} FSSSocialAction
 * @property {"most certainly" | "very likely" | "likely" | "maybe"} likelihood
 * @property {DEStringTemplateCharAndOther} reason
 * @property {DEStringTemplateCharAndOther} action
 */

/**
 * @typedef {Object} FSSDefinition
 * @property {FSSDescriptionComplex} description
 * @property {(info: FSSSocialActionInfo) => boolean} noticesThemInACrowd
 * @property {(info: FSSSocialActionInfo) => FSSOpenToActionReasoning} openToSocialInteractions
 * @property {(info: FSSSocialActionInfo) => FSSOpenToActionReasoning} openToAffection
 * @property {(info: FSSSocialActionInfo) => FSSOpenToActionReasoning} openToIntimateAffection
 * @property {(info: FSSSocialActionInfo) => FSSOpenToActionReasoning} openToSex
 * @property {(info: FSSSocialActionInfo) => FSSSocialAction[]} proneToInitiatingSocialInteractions
 * @property {(info: FSSSocialActionInfo) => FSSSocialAction[]} proneToInitiatingAffection
 * @property {(info: FSSSocialActionInfo) => FSSSocialAction[]} proneToInitiatingIntimateAffection
 * @property {(info: FSSSocialActionInfo) => FSSSocialAction[]} proneToInitiatingSex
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
 *     forgetThresholdOnceSeconds?: number,
 *     forgetThresholdSometimesSeconds?: number,
 *     forgetThresholdOftenSeconds?: number,
 *     forgetThresholdAllTheTimeSeconds?: number,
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
 * @param {FSSOptions} options
 * @param {number} dayLengthInSeconds
 * @returns {Record<string, FSSShiftDigest>}
 */
function processAccumulatedShiftIntoDigestibleInformation(DE, accumulatedShifts, options, dayLengthInSeconds) {
    /** @type {Map<string, {count: number, lastTime: bigint}>} */
    const occurrences = new Map();
    for (const shift of accumulatedShifts) {
        const reason = shift.reason.trim().toLowerCase().normalize().replace(/\s+/gu, " ");
        if (!reason) continue;

        const existing = occurrences.get(reason);
        if (existing) {
            existing.count++;
            if (shift.time.time > existing.lastTime) existing.lastTime = shift.time.time;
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
        // Retention stays fixed when travelling. Only the description uses local days.
        let thresholdSeconds;
        if (count < 10) {
            recurrence = exactCounts[count - 1] ?? "sometimes";
            thresholdSeconds = count === 1
                ? options.forgetThresholdOnceSeconds ?? 1_209_600
                : options.forgetThresholdSometimesSeconds ?? 2_592_000;
        } else if (count <= 20) {
            recurrence = "often";
            thresholdSeconds = options.forgetThresholdOftenSeconds ?? 7_776_000;
        } else {
            recurrence = "all the time";
            thresholdSeconds = options.forgetThresholdAllTheTimeSeconds ?? 31_536_000;
        }

        const ageSeconds = Number(DE.currentTime.time - lastTime);
        if (ageSeconds > thresholdSeconds) continue;
        const wholeDays = Math.max(0, Math.floor(ageSeconds / dayLengthInSeconds));
        digest[reason] = { recurrence, timing: recentTiming[wholeDays] ?? "in the past" };
    }
    return digest;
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
    "strongly not": -2,
    no: -1,
    maybe: 0,
    yes: 1,
    "strongly yes": 2,
};

/**
 * @param {string} charName
 * @param {string} towardsName
 * @param {FSSSocialAction[]} actions
 * @param {{
 *    char: DECompleteCharacterReference,
 *    other: DECompleteCharacterReference,
 *    otherRelationship: string | null,
 *    otherFamilyRelation: DEFamilyRelation | null,
 * }} infoForTemplate
 */
async function summarizeProneActions(charName, towardsName, actions, infoForTemplate) {
    const actionsResolved = await Promise.all(actions.map(async action => {
        return {
            action: (typeof action.action === "string" ? action.action : await action.action(infoForTemplate)).trim(),
            reason: (typeof action.reason === "string" ? action.reason : await action.reason(infoForTemplate)).trim(),
            likelihood: action.likelihood,
        }
    }));

    const likelihoodRank = { maybe: 0, likely: 1, "very likely": 2, "most certainly": 3 };
    /** @type {Map<string, { likelihood: FSSSocialAction["likelihood"], reasons: Set<string> }>} */
    const byAction = new Map();
    for (const { action, reason, likelihood } of actionsResolved) {
        if (!action) continue;
        let entry = byAction.get(action);
        if (!entry) {
            entry = { likelihood, reasons: new Set() };
            byAction.set(action, entry);
        } else if (likelihoodRank[likelihood] > likelihoodRank[entry.likelihood]) {
            entry.likelihood = likelihood;
        }
        if (reason) entry.reasons.add(reason);
    }

    if (!byAction.size) return "";
    const actionsResult = Array.from(byAction, ([action, { likelihood, reasons }]) =>
        `- ${likelihood}: ${action}` + (reasons.size ? ` (${Array.from(reasons).join(", ")})` : "")
    );

    return charName + " is prone to initiating the following actions towards " + towardsName + ":\n\n" + actionsResult.join("\n");
}

/**
 * @param {string} charName
 * @param {string} towardsName
 * @param {string} label
 * @param {FSSOpenToActionReasoning[]} responses
 */
function summarizeOpenToResponses(charName, towardsName, label, responses) {
    const score = responses.reduce((total, response) => total + WEIGHTS[response.open], 0);
    // A zero score with at least one response reflects tentative openness.
    const value = score < -1.25 ? "strongly not"
        : responses.length === 0 || score < 0 ? "strongly not"
            : score === 0 ? "not"
                : score === 1 ? "slightly"
                    : score === 2 ? "moderately"
                        : "strongly yes";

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

    const totalElaborations = elaborations.concat(elaborate);

    const listToDisplay = [...dedupeReasons(reasons), ...totalElaborations];

    return `${charName} is currently ${value} ${label} towards ${towardsName}${listToDisplay.length ? (reasons.length ? " because:" : ":") : "."}${listToDisplay.length ? "\n\n" + listToDisplay.map((r) => `- ${r}`).join("\n") : ""}`;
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
     * @param {DECompleteCharacterReference} char
     * @param {DECompleteCharacterReference} other
     */
    async function getSocialActionInfo(char, other) {
        const { location } = await DE.database.getCharacterLocationAndLocationSlot(char.id);
        const locationRef = location ? DE.world.locations[location] : undefined;
        const inPrivateLocation = !!locationRef?.isPrivate;
        const aloneTogether = !!locationRef && !!DE.stateFor[other.id] && char.id !== other.id
            && await DE.utils.characterInfo.isAloneWith(char, other);
        const bonds = DE.bonds[char.id]?.list ?? [];
        const bystanderGroups = new Set();
        if (location && !inPrivateLocation) {
            for (const id of await DE.database.getAllCharactersAtLocation(location)) {
                if (id === char.id || id === other.id || DE.stateFor[id].deadEnded) {
                    continue;
                }
                const bystanderBond = bonds.find(entry => entry.towards === id);
                if (bystanderBond?.seesAsFamilyRelation) {
                    bystanderGroups.add("family");
                } else if (!bystanderBond || bystanderBond.bondValue.isStranger) {
                    bystanderGroups.add("stranger");
                } else if (["friend", "bestFriend", "goodFriend", "closeFriend"].includes(char.bondSystem.bondGraduation(bystanderBond.bondValue))) {
                    bystanderGroups.add("friend");
                } else if (["foe", "hostile", "antagonistic", "unfriendly", "unpleasant"].includes(char.bondSystem.bondGraduation(bystanderBond.bondValue))) {
                    bystanderGroups.add("foe");
                } else {
                    bystanderGroups.add("other");
                }
            }
        }

        const believesDead = bonds.find(entry => entry.towards === other.id)?.believesDead ?? false;

        const canSeeThem = await DE.utils.characterInfo.canSeeCharacter(other, char);

        /** @type {FSSSocialActionInfo} */
        const info = {
            char,
            other,
            attractionLevel: DE.utils.bonds.isAttractedToWithLevel(char, other),
            isFamily: !!bonds.find(entry => entry.towards === other.id)?.seesAsFamilyRelation,
            inPrivateAloneTogether: inPrivateLocation && aloneTogether,
            inPublicAloneTogether: !inPrivateLocation && aloneTogether,
            inPublicAroundFamily: bystanderGroups.size === 1 && bystanderGroups.has("family"),
            inPublicAroundFriends: bystanderGroups.size === 1 && bystanderGroups.has("friend"),
            inPublicAroundStrangers: bystanderGroups.size === 1 && bystanderGroups.has("stranger"),
            inPublicAroundFoes: bystanderGroups.size === 1 && bystanderGroups.has("foe"),
            believesDeadInPresenceOfTheBody: believesDead && (canSeeThem !== "invisible"),
            believesDead,
        };

        const dayLengthInSeconds = locationRef?.clockSystem?.dayLengthInSeconds ?? DE.world.clockSystem?.dayLengthInSeconds ?? 86_400;
        return { info, dayLengthInSeconds };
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
                tracks: "positive",
                tunable: true,
                max: 100,
                min: -100,
            },
            competence: {
                tracks: "neutral",
                tunable: true,
                max: 100,
                min: -100,
            },
            creep: {
                tracks: "negative",
                tunable: true,
                max: 100,
                min: 0,
            },
            maliciousness: {
                tracks: "neutral",
                tunable: true,
                max: 100,
                min: -100,
            },
            romance: {
                tracks: "positive",
                tunable: true,
                max: 100,
                min: 0,
            },
            stranger: {
                tracks: "positive",
                tunable: true,
                max: 100,
                min: -100,
            },
            isStranger: {
                tracks: "neutral",
                tunable: false,
                max: 1,
                min: 0,
            },
            trust: {
                tracks: "positive",
                tunable: true,
                max: 100,
                min: -100,
            },
            caretaker: {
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
                },
                {
                    shift: (bond, char, other) => {
                        if (other.id === DE.user && char.state["@bond-systems/full-standard-bond-system/bond"]) {
                            const baseBond = char.state["@bond-systems/full-standard-bond-system/bond"];
                            const allStrangerBonds = RANGES.stranger.map(([key]) => key);
                            const isStrangerBondBase = allStrangerBonds.includes(baseBond);
                            if (isStrangerBondBase) {
                                // stranger bonds are too broad, so we will shift manually
                                if (baseBond === "strangerGood_5_100") {
                                    bond.stranger = 10;
                                } else if (baseBond === "strangerNeutral_n5_5") {
                                    bond.stranger = 0;
                                } else if (baseBond === "strangerBad_n100_n5") {
                                    bond.stranger = -10;
                                }
                                bond.isStranger = 1;
                            } else {
                                const range = RANGES.bond.find(([key]) => key === baseBond);
                                if (range) {
                                    const [, min, max] = range;
                                    bond.bond = (min + max) / 2;
                                    bond.isStranger = 0;
                                }
                            }
                        }
                        if (other.id === DE.user && char.state["@bond-systems/full-standard-bond-system/competence"]) {
                            const range = RANGES.competence.find(([key]) => key === char.state["@bond-systems/full-standard-bond-system/competence"]);
                            if (range) bond.competence = (range[1] + range[2]) / 2;
                        }
                        if (other.id === DE.user && char.state["@bond-systems/full-standard-bond-system/creep"]) {
                            const range = RANGES.creep.find(([key]) => key === char.state["@bond-systems/full-standard-bond-system/creep"]);
                            if (range) bond.creep = (range[1] + range[2]) / 2;
                        }
                        if (other.id === DE.user && char.state["@bond-systems/full-standard-bond-system/maliciousness"]) {
                            const range = RANGES.maliciousness.find(([key]) => key === char.state["@bond-systems/full-standard-bond-system/maliciousness"]);
                            if (range) bond.maliciousness = (range[1] + range[2]) / 2;
                        }
                        if (other.id === DE.user && char.state["@bond-systems/full-standard-bond-system/romance"]) {
                            const range = RANGES.romance.find(([key]) => key === char.state["@bond-systems/full-standard-bond-system/romance"]);
                            if (range) bond.romance = (range[1] + range[2]) / 2;
                        }
                        if (other.id === DE.user && char.state["@bond-systems/full-standard-bond-system/trust"]) {
                            const range = RANGES.trust.find(([key]) => key === char.state["@bond-systems/full-standard-bond-system/trust"]);
                            if (range) bond.trust = (range[1] + range[2]) / 2;
                        }
                        if (other.id === DE.user && char.state["@bond-systems/full-standard-bond-system/caretaker"]) {
                            const range = RANGES.caretaker.find(([key]) => key === char.state["@bond-systems/full-standard-bond-system/caretaker"]);
                            if (range) bond.caretaker = (range[1] + range[2]) / 2;
                        }
                        return bond;
                    }
                },
            ],
        },
        takesNotice: async (bond, char, other) => {
            const { info } = await getSocialActionInfo(char, other);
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
            const sameSlot = info.sameSlot ? 1 : 0;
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
            const existingBond = DE.utils.bonds.getBondTowards(char, other);

            const { info, dayLengthInSeconds } = await getSocialActionInfo(char, other);

            const otherFamilyRelation = DE.bonds[char.id]?.list.find(entry => entry.towards === other.id)?.seesAsFamilyRelation ?? null;
            const otherRelationshipName = DE.bonds[char.id]?.list.find(entry => entry.towards === other.id)?.relationshipNameOverride ?? (
                char.bondSystem.relationshipName ? await char.bondSystem.relationshipName(existingBond.bondValue, char, other) : null
            ) ?? null;

            /**
             * @type {Record<string, string>}
             */
            const newBaseBondMatrixValues = {};

            /**
             * @type {Record<string, Record<string, string>>}
             */
            const newSpecificBondMatrixValues = {};

            /**
             * @type {FSSOpenToActionReasoning[]}
             */
            const openToAffections = [];

            /**
             * @type {FSSOpenToActionReasoning[]}
             */
            const openToIntimateAffections = [];

            /**
             * @type {FSSOpenToActionReasoning[]}
             */
            const openToSexs = [];

            /**
             * @type {FSSOpenToActionReasoning[]}
             */
            const openToSocialInteractions = [];

            /**
             * @type {FSSSocialAction[]}
             */
            const proneToInitiatingSocialInteractions = [];

            /**
             * @type {FSSSocialAction[]}
             */
            const proneToInitiatingAffectionateInteractions = [];

            /**
             * @type {FSSSocialAction[]}
             */
            const proneToInitiatingSexualInteractions = [];

            /**
             * @type {FSSSocialAction[]}
             */
            const proneToInitiatingIntimateAffectionateInteractions = [];

            for (const dimension of Object.keys(RANGES)) {
                if (dimension === "stranger") continue;
                const actualBondDimension = /** @type {*} */ (dimension === "bond" && bond.bondValue.isStranger ? "stranger" : dimension);
                const bondValue = bond.bondValue[actualBondDimension];
                const definition = findDefinition(actualBondDimension, bondValue);
                if (!definition) continue;

                openToAffections.push(definition.openToAffection(info));
                openToIntimateAffections.push(definition.openToIntimateAffection(info));
                openToSexs.push(definition.openToSex(info));
                openToSocialInteractions.push(definition.openToSocialInteractions(info));

                proneToInitiatingIntimateAffectionateInteractions.push(...definition.proneToInitiatingIntimateAffection(info));
                proneToInitiatingSexualInteractions.push(...definition.proneToInitiatingSex(info));
                proneToInitiatingSocialInteractions.push(...definition.proneToInitiatingSocialInteractions(info));
                proneToInitiatingAffectionateInteractions.push(...definition.proneToInitiatingAffection(info));

                newBaseBondMatrixValues[actualBondDimension] = info.believesDead ? (
                    typeof definition.description.believesDead === "string" ? definition.description.believesDead : await definition.description.believesDead({
                        char,
                        other,
                        otherFamilyRelation,
                        otherRelationship: otherRelationshipName,
                    })
                ).trim() : (typeof definition.description.general === "string" ? definition.description.general : await definition.description.general({
                    char,
                    other,
                    otherFamilyRelation,
                    otherRelationship: otherRelationshipName,
                })).trim();

                if (info.believesDeadInPresenceOfTheBody && definition.description.believesDeadInPresenceOfTheBody) {
                    if (!newSpecificBondMatrixValues["believesDeadInPresenceOfTheBody"]) newSpecificBondMatrixValues["believesDeadInPresenceOfTheBody"] = {};
                    newSpecificBondMatrixValues["believesDeadInPresenceOfTheBody"][actualBondDimension] = (typeof definition.description.believesDeadInPresenceOfTheBody === "string" ? definition.description.believesDeadInPresenceOfTheBody : await definition.description.believesDeadInPresenceOfTheBody({
                        char,
                        other,
                        otherFamilyRelation,
                        otherRelationship: otherRelationshipName,
                    })).trim();
                }

                if (!info.believesDead) {
                    if (info.inPrivateAloneTogether && definition.description.inPrivateAloneTogether) {
                        if (!newSpecificBondMatrixValues["inPrivateAloneTogether"]) newSpecificBondMatrixValues["inPrivateAloneTogether"] = {};
                        newSpecificBondMatrixValues["inPrivateAloneTogether"][actualBondDimension] = (typeof definition.description.inPrivateAloneTogether === "string" ? definition.description.inPrivateAloneTogether : await definition.description.inPrivateAloneTogether({
                            char,
                            other,
                            otherFamilyRelation,
                            otherRelationship: otherRelationshipName,
                        })).trim();
                    }

                    if (info.inPublicAloneTogether && definition.description.inPublicAloneTogether) {
                        if (!newSpecificBondMatrixValues["inPublicAloneTogether"]) newSpecificBondMatrixValues["inPublicAloneTogether"] = {};
                        newSpecificBondMatrixValues["inPublicAloneTogether"][actualBondDimension] = (typeof definition.description.inPublicAloneTogether === "string" ? definition.description.inPublicAloneTogether : await definition.description.inPublicAloneTogether({
                            char,
                            other,
                            otherFamilyRelation,
                            otherRelationship: otherRelationshipName,
                        })).trim();
                    }

                    if (info.inPublicAroundFamily && definition.description.inPublicAroundFamily) {
                        if (!newSpecificBondMatrixValues["inPublicAroundFamily"]) newSpecificBondMatrixValues["inPublicAroundFamily"] = {};
                        newSpecificBondMatrixValues["inPublicAroundFamily"][actualBondDimension] = (typeof definition.description.inPublicAroundFamily === "string" ? definition.description.inPublicAroundFamily : await definition.description.inPublicAroundFamily({
                            char,
                            other,
                            otherFamilyRelation,
                            otherRelationship: otherRelationshipName,
                        })).trim();
                    }

                    if (info.inPublicAroundFriends && definition.description.inPublicAroundFriends) {
                        if (!newSpecificBondMatrixValues["inPublicAroundFriends"]) newSpecificBondMatrixValues["inPublicAroundFriends"] = {};
                        newSpecificBondMatrixValues["inPublicAroundFriends"][actualBondDimension] = (typeof definition.description.inPublicAroundFriends === "string" ? definition.description.inPublicAroundFriends : await definition.description.inPublicAroundFriends({
                            char,
                            other,
                            otherFamilyRelation,
                            otherRelationship: otherRelationshipName,
                        })).trim();
                    }

                    if (info.inPublicAroundStrangers && definition.description.inPublicAroundStrangers) {
                        if (!newSpecificBondMatrixValues["inPublicAroundStrangers"]) newSpecificBondMatrixValues["inPublicAroundStrangers"] = {};
                        newSpecificBondMatrixValues["inPublicAroundStrangers"][actualBondDimension] = (typeof definition.description.inPublicAroundStrangers === "string" ? definition.description.inPublicAroundStrangers : await definition.description.inPublicAroundStrangers({
                            char,
                            other,
                            otherFamilyRelation,
                            otherRelationship: otherRelationshipName,
                        })).trim();
                    }

                    if (info.inPublicAroundFoes && definition.description.inPublicAroundFoes) {
                        if (!newSpecificBondMatrixValues["inPublicAroundFoes"]) newSpecificBondMatrixValues["inPublicAroundFoes"] = {};
                        newSpecificBondMatrixValues["inPublicAroundFoes"][actualBondDimension] = (typeof definition.description.inPublicAroundFoes === "string" ? definition.description.inPublicAroundFoes : await definition.description.inPublicAroundFoes({
                            char,
                            other,
                            otherFamilyRelation,
                            otherRelationship: otherRelationshipName,
                        })).trim();
                    }
                }
            }

            const newAccumulatedShifts = processAccumulatedShiftIntoDigestibleInformation(DE, bond.accumulatedShifts, options, dayLengthInSeconds);

            const attractionReasoning = DE.utils.bonds.isAttractedToWithReasoning(char, other).reasoning;

            /**
             * @type {Array<string>}
             */
            const listOfTraits = [attractionReasoning ? "- " + attractionReasoning : ""];
            if (info.believesDead) {
                listOfTraits.push("- " + DE.utils.templates.formatCharacterName(other, char, { type: "definite" }) + " is believed to be dead by " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + ".");
            }
            for (const dimension of Object.keys(newBaseBondMatrixValues)) {
                if (!newBaseBondMatrixValues[dimension]) continue;
                listOfTraits.push("- " + newBaseBondMatrixValues[dimension]);
            }

            /**
             * @type {Array<string>}
             */
            const listOfLearnings = [];
            for (const learning of bond.accumulatedLearnings) {
                listOfLearnings.push("- " + DE.utils.templates.formatCharacterName(other, char, { type: "definite" }) + ": " + learning.claimAboutOther);
            }

            /**
             * @type {Array<string>}
             */
            const listOfShifts = [];
            for (const [reason, shift] of Object.entries(newAccumulatedShifts)) {
                listOfShifts.push("- " + shift.recurrence + ", " + shift.timing + ", " + reason + ". By " + DE.utils.templates.formatCharacterName(other, char, { type: "definite" }));
            }

            let returnOverview = listOfTraits.join("\n");

            for (const [keyReason, keyMatrixValue] of Object.entries(newSpecificBondMatrixValues)) {
                if (Object.keys(keyMatrixValue).length) {
                    if (keyReason === "believesDeadInPresenceOfTheBody") {
                        returnOverview += "\n\nBecause " + DE.utils.templates.formatCharacterName(other, char, { type: "definite" }) + " is believed to be dead by " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + ", and their body is currently present, the following is also relevant:\n\n";
                    } else if (keyReason === "inPrivateAloneTogether") {
                        returnOverview += "\n\nBecause " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + " and " + DE.utils.templates.formatCharacterName(other, char) + " are in a private location together, the following is also relevant:\n\n";
                    } else if (keyReason === "inPublicAloneTogether") {
                        returnOverview += "\n\nBecause " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + " and " + DE.utils.templates.formatCharacterName(other, char) + " are in a public location together, the following is also relevant:\n\n";
                    } else if (keyReason === "inPublicAroundFamily") {
                        returnOverview += "\n\nBecause " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + " and " + DE.utils.templates.formatCharacterName(other, char) + " are in a public location together with family members around, the following is also relevant:\n\n";
                    } else if (keyReason === "inPublicAroundFriends") {
                        returnOverview += "\n\nBecause " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + " and " + DE.utils.templates.formatCharacterName(other, char) + " are in a public location together with friends around, the following is also relevant:\n\n";
                    } else if (keyReason === "inPublicAroundStrangers") {
                        returnOverview += "\n\nBecause " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + " and " + DE.utils.templates.formatCharacterName(other, char) + " are in a public location together with strangers around, the following is also relevant:\n\n";
                    } else if (keyReason === "inPublicAroundFriends") {
                        returnOverview += "\n\nBecause " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + " and " + DE.utils.templates.formatCharacterName(other, char) + " are in a public location together with friends around, the followingis also relevant:\n\n";
                    } else if (keyReason === "inPublicAroundFoes") {
                        returnOverview += "\n\nBecause " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + " and " + DE.utils.templates.formatCharacterName(other, char) + " are in a public location together with characters they don't like around, the following is also relevant:\n\n";
                    }

                    /**
                     * @type {Array<string>}
                     */
                    const listOfSpecificTraits = [];
                    for (const dimension of Object.keys(keyMatrixValue)) {
                        if (!keyMatrixValue[dimension]) continue;
                        listOfSpecificTraits.push("- " + keyMatrixValue[dimension]);
                    }

                    returnOverview += "\n\n" + listOfSpecificTraits.join("\n");
                }
            }

            let allOverview = returnOverview;

            if (listOfLearnings.length) {
                allOverview += "\n\nThings " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }) + " has learned about " + DE.utils.templates.formatCharacterName(other, char, { type: "definite" }) + " over time:\n\n";
                allOverview += listOfLearnings.join("\n");
            }

            if (listOfShifts.length) {
                allOverview += "\n\nThings that have caused changes in the relationship over time:\n\n";
                allOverview += listOfShifts.join("\n");
            }

            const affectionSummary = summarizeOpenToResponses(DE.utils.templates.formatCharacterName(char, char, { type: "definite", capitalize: true }), DE.utils.templates.formatCharacterName(other, char, { type: "definite" }), "open to affection", openToAffections);
            const intimateAffectionSummary = summarizeOpenToResponses(DE.utils.templates.formatCharacterName(char, char, { type: "definite", capitalize: true }), DE.utils.templates.formatCharacterName(other, char, { type: "definite" }), "open to intimate affection", openToIntimateAffections);
            const sexSummary = summarizeOpenToResponses(DE.utils.templates.formatCharacterName(char, char, { type: "definite", capitalize: true }), DE.utils.templates.formatCharacterName(other, char, { type: "definite" }), "open to sex", openToSexs);
            const socialInteractionsSummary = summarizeOpenToResponses(DE.utils.templates.formatCharacterName(char, char, { type: "definite", capitalize: true }), DE.utils.templates.formatCharacterName(other, char, { type: "definite" }), "open to social interactions", openToSocialInteractions);

            allOverview += "\n\n" + affectionSummary + "\n\n" + intimateAffectionSummary + "\n\n" + sexSummary + "\n\n" + socialInteractionsSummary;

            const allProneActions = [...proneToInitiatingSocialInteractions, ...proneToInitiatingAffectionateInteractions, ...proneToInitiatingSexualInteractions, ...proneToInitiatingIntimateAffectionateInteractions];
            if (allProneActions.length) {
                allOverview += "\n\n" + await summarizeProneActions(DE.utils.templates.formatCharacterName(char, char, { type: "definite", capitalize: true }), DE.utils.templates.formatCharacterName(other, char, { type: "definite" }), allProneActions, {
                    char,
                    other,
                    otherFamilyRelation,
                    otherRelationship: otherRelationshipName,
                });
            }

            // same as the old one
            return {
                all: {
                    title: "Full description of the relationship, resolve contradictions as needed considering the personality of " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }),
                    info: allOverview,
                },
                overview: {
                    title: "General overview of the relationship, resolve contradictions as needed considering the personality of " + DE.utils.templates.formatCharacterName(char, char, { type: "definite" }),
                    info: returnOverview,
                },
            };
        },
    };

    return forcedCharacterWithBonds;
}

engine.exports = {
    type: "misc",
    description: "A complex 10 dimensional bond system with a lot of fine tuning.",
    exposeProperties: {
        "@bond-systems/full-standard-bond-system/bond": {
            type: "string",
            displayDefault: "auto",
            label: "Default bond towards user",
            propertyLocation: "characters",
            affectOnlyCharactersRequiresExposeMetadataTruthyValue: [
                "@bond-systems/full-standard-bond-system/uses",
            ],
            affectOnlyCharactersDeniesUser: true,
            warning: "This doesn't mean you have shared any life experiences together which can be confusing for some characters. The bond system is meant so they meet you as strangers and build a relationship over time, without this, the character cannot even reason `why` they have a bond with you; you should add false memories in the character's advanced settings to make it more cohesive.",
            options: [
                {
                    "value": "foe_n100_n50",
                    "label": "Foe",
                    "description": "The character sees the user as a serious enemy.",
                },
                {
                    "value": "hostile_n50_n35",
                    "label": "Hostile",
                    "description": "The character and the user have a hostile relationship.",
                },
                {
                    "value": "antagonistic_n35_n20",
                    "label": "Antagonistic",
                    "description": "The character and the user have an antagonistic relationship.",
                },
                {
                    "value": "unfriendly_n20_n10",
                    "label": "Unfriendly",
                    "description": "The character and the user have an unfriendly relationship.",
                },
                {
                    "value": "unpleasant_n10_0",
                    "label": "Unpleasant",
                    "description": "The character and the user have an unpleasant relationship.",
                },
                {
                    "value": "acquaintance_0_10",
                    "label": "Acquaintance",
                    "description": "The character and the user are acquaintances.",
                },
                {
                    "value": "friendly_10_20",
                    "label": "Friendly",
                    "description": "The character and the user have a friendly relationship.",
                },
                {
                    "value": "goodFriend_20_35",
                    "label": "Good Friend",
                    "description": "The character and the user have a good friendship.",
                },
                {
                    "value": "closeFriend_35_50",
                    "label": "Close Friend",
                    "description": "The character and the user have a close friendship.",
                },
                {
                    "value": "bestFriend_50_100",
                    "label": "Best Friend",
                    "description": "The character and the user are best friends.",
                },
                {
                    "value": "strangerBad_n100_n5",
                    "label": "Stranger (Bad)",
                    "description": "The character sees the user as a bad stranger.",
                },
                {
                    "value": "strangerNeutral_n5_5",
                    "label": "Stranger (Neutral)",
                    "description": "The character sees the user as a neutral stranger.",
                },
                {
                    "value": "strangerGood_5_100",
                    "label": "Stranger (Good)",
                    "description": "The character sees the user as a good stranger.",
                },
                {
                    "value": "auto",
                    "label": "Automatic",
                    "description": "Keep the default automatically determined by the system, based on the character's personality and other factors.",
                },
            ]
        },
        "@bond-systems/full-standard-bond-system/competence": {
            type: "string",
            displayDefault: "auto",
            label: "Perceived competence towards user",
            propertyLocation: "characters",
            affectOnlyCharactersRequiresExposeMetadataTruthyValue: [
                "@bond-systems/full-standard-bond-system/uses",
            ],
            affectOnlyCharactersDeniesUser: true,
            options: [
                { value: "totallyIncompetent_n100_n50", label: "Will see the user as totally incompetent" },
                { value: "deeplyIncompetent_n50_n35", label: "Will see the user as deeply incompetent" },
                { value: "incompetent_n35_n20", label: "Will see the user as incompetent" },
                { value: "mediocre_n20_n10", label: "Will see the user as mediocre" },
                { value: "barelyCompetent_n10_0", label: "Will see the user as barely competent" },
                { value: "neutral_0_10", label: "Neutral" },
                { value: "somewhatCompetent_10_20", label: "Will see the user as somewhat competent" },
                { value: "competent_20_35", label: "Will see the user as competent" },
                { value: "highlyCompetent_35_50", label: "Will see the user as highly competent" },
                { value: "masterOfTheCraft_50_100", label: "Will see the user as a master of the craft" },
                { value: "auto", label: "Automatic", description: "Keep the first impression calculated by the system, including any initial shifts." },
            ],
        },
        "@bond-systems/full-standard-bond-system/creep": {
            type: "string",
            displayDefault: "auto",
            label: "Perceived creepiness towards user",
            propertyLocation: "characters",
            affectOnlyCharactersRequiresExposeMetadataTruthyValue: [
                "@bond-systems/full-standard-bond-system/uses",
            ],
            affectOnlyCharactersDeniesUser: true,
            options: [
                { value: "neutral_0_10", label: "Will see the user neutrally" },
                { value: "creep_10_20", label: "Will see the user as a creep" },
                { value: "obsessive_20_35", label: "Will see the user as having an unhealthy obsessive interest towards them" },
                { value: "stalker_35_50", label: "Will see the user as a stalker" },
                { value: "abuser_50_100", label: "Will see the user as an abuser" },
                { value: "auto", label: "Automatic", description: "Keep the first impression calculated by the system, including any initial shifts." },
            ],
        },
        "@bond-systems/full-standard-bond-system/maliciousness": {
            type: "string",
            displayDefault: "auto",
            label: "Perceived maliciousness towards user",
            propertyLocation: "characters",
            affectOnlyCharactersRequiresExposeMetadataTruthyValue: [
                "@bond-systems/full-standard-bond-system/uses",
            ],
            affectOnlyCharactersDeniesUser: true,
            options: [
                { value: "incapableOfWrong_n100_n50", label: "Will think the user is incapable of wrong" },
                { value: "anAngel_n50_n35", label: "Will think the user is an angel" },
                { value: "aPureSoul_n35_n20", label: "Will think the user is a pure soul" },
                { value: "virtuous_n20_n10", label: "Will think the user is virtuous" },
                { value: "good_n10_0", label: "Will think the user is good" },
                { value: "neutral_0_10", label: "Will think the user is neutral" },
                { value: "mischievous_10_20", label: "Will think the user is mischievous" },
                { value: "bad_20_35", label: "Will think the user is bad" },
                { value: "evil_35_50", label: "Will think the user is evil" },
                { value: "pureEvil_50_75", label: "Will think the user is pure evil" },
                { value: "satanHimself_75_100", label: "Will think the user is Satan himself" },
                { value: "auto", label: "Automatic", description: "Keep the first impression calculated by the system, including any initial shifts." },
            ],
        },
        "@bond-systems/full-standard-bond-system/romance": {
            type: "string",
            displayDefault: "auto",
            label: "Romantic interest towards user",
            propertyLocation: "characters",
            affectOnlyCharactersRequiresExposeMetadataTruthyValue: [
                "@bond-systems/full-standard-bond-system/uses",
            ],
            affectOnlyCharactersDeniesUser: true,
            options: [
                { value: "noRomanticInterest_0_10", label: "Will have no romantic interest in the user" },
                { value: "slightRomanticInterest_10_20", label: "Will have a slight romantic interest in the user" },
                { value: "romanticInterest_20_35", label: "Will have a romantic interest in the user" },
                { value: "strongRomanticInterest_35_50", label: "Will have a strong romantic interest in the user" },
                { value: "deepInLove_50_100", label: "Will be deeply in love with the user" },
                { value: "auto", label: "Automatic", description: "Keep the first impression calculated by the system, including any initial shifts." },
            ],
        },
        "@bond-systems/full-standard-bond-system/trust": {
            type: "string",
            displayDefault: "auto",
            label: "Trust towards user",
            propertyLocation: "characters",
            affectOnlyCharactersRequiresExposeMetadataTruthyValue: [
                "@bond-systems/full-standard-bond-system/uses",
            ],
            affectOnlyCharactersDeniesUser: true,
            options: [
                { value: "betrayerMasterOfLies_n100_n50", label: "Will think the user is a betrayer, master of lies" },
                { value: "extremelyDeceitful_n50_n35", label: "Will think the user is extremely deceitful" },
                { value: "deceitful_n35_n20", label: "Will think the user is deceitful" },
                { value: "questionable_n20_n10", label: "Will think the user is questionable" },
                { value: "unreliable_n10_0", label: "Will think the user is unreliable" },
                { value: "neutral_0_10", label: "Neutral" },
                { value: "trustworthy_10_20", label: "Will think the user is trustworthy" },
                { value: "honest_20_35", label: "Will think the user is honest" },
                { value: "veryHonest_35_50", label: "Will think the user is very honest" },
                { value: "incorruptible_50_100", label: "Will think the user is incorruptible" },
                { value: "auto", label: "Automatic", description: "Keep the first impression calculated by the system, including any initial shifts." },
            ],
        },
        "@bond-systems/full-standard-bond-system/caretaker": {
            type: "string",
            displayDefault: "auto",
            label: "Protectiveness towards user",
            propertyLocation: "characters",
            affectOnlyCharactersRequiresExposeMetadataTruthyValue: [
                "@bond-systems/full-standard-bond-system/uses",
            ],
            affectOnlyCharactersDeniesUser: true,
            options: [
                { value: "neutral_0_10", label: "Neutral" },
                { value: "needsSomeProtection_10_20", label: "Will think the user needs some protection" },
                { value: "needsProtection_20_35", label: "Will think the user needs protection" },
                { value: "needsALotOfProtection_35_50", label: "Will think the user needs a lot of protection" },
                { value: "needsConstantProtection_50_100", label: "Will think the user needs constant protection" },
                { value: "auto", label: "Automatic", description: "Keep the first impression calculated by the system, including any initial shifts." },
            ],
        },
    },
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
            description: {
                general: "",
                believesDead: "",
            },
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
