import { getPowerLevelFromCharacter, getWhatCanSolo, powerTiers } from './character-info.js';

const bandLimits = [10, 20, 50, 70, 90, Infinity];
const bandNames = ['very low', 'low', 'mid', 'high', 'top', 'peak'];
/** @param {number} value */
const bandOf = value => bandLimits.findIndex(limit => value <= limit);

/** @param {DECompleteCharacterReference} target
 * @param {number} perception
 * @param {DEBond} bond */
function perceivedPower(target, perception, bond) {
    let tier = bond.believedTier || (target.apparentTier ?? target.tier);
    let tierValue = target.apparentTierValue ?? target.tierValue;
    if (perception >= 0.9) return { tier: target.tier, tierValue: target.tierValue };
    if (perception > 0.7) {
        if (tier !== target.tier) {
            const index = powerTiers.indexOf(tier);
            tier = powerTiers[index + Math.sign(powerTiers.indexOf(target.tier) - index)];
        } else {
            const band = bandOf(tierValue);
            const actualBand = bandOf(target.tierValue);
            if (actualBand > band) tierValue = Math.min(target.tierValue, bandLimits[band + 1]);
            if (actualBand < band) tierValue = Math.max(target.tierValue, bandLimits[band - 1]);
        }
    }
    return { tier, tierValue };
}

/** @param {{tier: DECharacterTier, tierValue: number}} power */
function capability({ tier, tierValue }) {
    return `in the ${bandNames[bandOf(tierValue)]} range of the ${tier.replace('_', ' ')} tier (${getWhatCanSolo(tier, tierValue)})`;
}

/** @param {number} tierDifference */
function damage(tierDifference) {
    if (tierDifference < -1) return 'cannot hurt';
    if (tierDifference === -1) return 'can only slightly hurt';
    return 'can damage';
}

/**
 * @param {DECompleteCharacterReference} observer
 * @param {{tier: DECharacterTier, tierValue: number}} opponent
 * @param {string} self
 * @param {string} other
 * @returns {{
 *    basic: string,
 *    outcome: string,
 *    outcomeVerbFromObserver: string,
 * }}
 */
function combatAssessment(observer, opponent, self, other) {
    const ratio = getPowerLevelFromCharacter(observer) / getPowerLevelFromCharacter(opponent);
    const [stronger, weaker] = ratio >= 1 ? [self, other] : [other, self];
    const advantage = Math.max(ratio, 1 / ratio);
    let comparison;
    let outcome;
    let outcomeVerbFromObserver = "might";
    if (advantage >= 100) {
        comparison = `${stronger} is overwhelmingly more powerful and faces no threat from ${weaker}.`;
        outcome = `any unarmed attack from ${weaker} would be futile and not cause any damage, while ${stronger} could easily defeat ${weaker} with barely any effort.`;
        if (stronger === other) outcomeVerbFromObserver = "might futilely";
    } else if (advantage >= 10) {
        comparison = `${stronger} is far more powerful and faces no threat from ${weaker}.`;
        outcome = `any unarmed attack from ${weaker} would be largely ineffective, while ${stronger} could easily defeat ${weaker} with minimal effort.`;
        if (stronger === other) outcomeVerbFromObserver = "might futilely";
    } else if (advantage >= 5) {
        comparison = `${stronger} is more powerful and faces at most a minor threat from ${weaker}.`;
        outcome = `any unarmed attack from ${weaker} would cause limited damage, while ${stronger} could defeat ${weaker} with relative ease.`;
    } else if (advantage >= 2) {
        comparison = `${stronger} is somewhat more powerful, though ${weaker} poses a small threat.`;
        outcome = `any unarmed attack from ${weaker} would cause some damage, while ${stronger} could defeat ${weaker} with relative ease.`;
    } else if (advantage >= 1.5) {
        comparison = `${stronger} is slightly more powerful, though ${weaker} poses a minor threat.`;
        outcome = `any unarmed attack from ${weaker} would cause moderate damage, while ${stronger} could defeat ${weaker} with some effort.`;
    } else if (advantage >= 1.25) {
        comparison = `${stronger} is a bit more powerful, though ${weaker} poses a minor threat.`;
        outcome = `any unarmed attack from ${weaker} would cause some damage, while ${stronger} could defeat ${weaker} with some effort.`;
    } else {
        comparison = `${self} and ${other} are about equally powerful and pose a threat to each other.`;
        outcome = `any unarmed attack from either side would cause significant damage, and the outcome of a confrontation would depend on strategy, skill, and luck.`;
    }
    const gap = powerTiers.indexOf(observer.tier) - powerTiers.indexOf(opponent.tier);
    return {
        basic: `${comparison} In unarmed combat, ${self} ${damage(gap)} ${other}, and ${other} ${damage(-gap)} ${self}.`,
        outcome: outcome,
        outcomeVerbFromObserver,
    }
}

/**
 * Build the observer's relationship with one character, using the same description
 * contexts and extra information as getInternalDescriptionOfCharacter.
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} observer
 * @param {DECompleteCharacterReference} target
 * @param {DEBond} bond
 * @returns {Promise<DEPerspectiveCharacter['relationship']>}
 */
export async function buildPerspectiveRelationship(DE, observer, target, bond) {
    /** @type {DEPerspectiveCharacter['relationship']} */
    const result = {
        bond: "strangerNeutral",
        romance: "noRomanticInterest",
        stranger: true,
        title: DE.utils.templates.formatCharacterName(target, observer, { type: 'definite' }),
        overview: {
            title: '',
            info: '',
        },
        all: {
            title: '',
            info: '',
        },
        combatDynamics: '',
        rank: 0,
    };
    if (observer.id === target.id) return result;

    const selfName = DE.utils.templates.formatCharacterName(observer, observer, { type: "definite" });
    const selfNameCapitalized = DE.utils.templates.formatCharacterName(observer, observer, { type: "definite", capitalize: true });
    const otherRef = result.title;
    const perceived = perceivedPower(target, observer.perception, bond);
    const apparentCapability = capability(perceived);
    const actualCapability = capability(target);
    const accuracy = apparentCapability === actualCapability ? 'This is accurate.'
        : `This is inaccurate. In reality, ${otherRef} is ${actualCapability}.`;
    result.combatDynamics = `${selfNameCapitalized} perceives ${otherRef} to be ${apparentCapability}. ${accuracy}`;
    const apparentCombat = combatAssessment(observer, perceived, selfName, otherRef);
    const actualCombat = combatAssessment(observer, target, selfName, otherRef);

    result.combatDynamics += `\n\nIn ${selfName}'s assessment, ${apparentCombat.basic}, ${apparentCombat.outcome}`;
    result.combatDynamics += apparentCombat.basic === actualCombat.basic ? ' This is accurate.' : `\n\nIn reality, ${actualCombat.basic}, ${actualCombat.outcome}`;

    // TODO TODOWEAPONS, add if they were to use weapons, these specific weapons what the outcome would be
    // weapons will get explicit information.
    // non-weapons will get a general overview of what the outcome would be.
    const carriedWeapons = [];
    const aroundWeapons = [];

    const otherRelationship = bond.relationshipNameOverride || (observer.bondSystem.relationshipName ? await observer.bondSystem.relationshipName(bond.bondValue, observer, target) : null);

    const combatMechanisms = (await Promise.all(observer.combat.map(async (c) => {
        if (typeof c === 'string') return c;
        return c({
            char: observer,
            other: target,
            otherFamilyRelation: bond.seesAsFamilyRelation,
            otherRelationship,
        })
    }))).filter(Boolean);

    if (combatMechanisms.length > 0) {
        result.combatDynamics += `\n\nIf ${selfName} and ${otherRef} were to engage in combat, ${selfName} ${actualCombat.outcomeVerbFromObserver} try one of the following:\n\n- ${combatMechanisms.join('\n- ')}`;
    }

    const bondSystem = observer.bondSystem;
    result.stranger = bondSystem.isStranger(bond.bondValue);
    result.bond = bondSystem.bondGraduation(bond.bondValue);
    result.romance = bondSystem.romanceGraduation(bond.bondValue);
    result.rank = bondSystem.rankRelationship(bond.bondValue, observer, target);

    const familyRelation = bond.seesAsFamilyRelation;
    const templateInfo = {
        char: observer,
        other: target,
        otherFamilyRelation: familyRelation,
        otherRelationship: /** @type {string | null} */ (null),
    };
    const relationshipName = bond.relationshipNameOverride || (bondSystem.relationshipName ? await bondSystem.relationshipName(bond.bondValue, observer, target) : null);
    templateInfo.otherRelationship = relationshipName || null;
    result.title = DE.utils.templates.formatCharacterName(target, observer, { type: 'definite' })
        + (relationshipName ? ` (${relationshipName})` : '')
        + (bond.believesDead ? ' (Believes Dead)' : '');

    const bondTexts = await bondSystem.writeBond(bond, observer, target);

    result.all = bondTexts.all;
    result.overview =  bondTexts.overview;
    return result;
}
