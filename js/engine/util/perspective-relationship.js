import { getPowerLevelFromCharacter, getWhatCanSolo, powerTiers } from './character-info.js';

const bandLimits = [10, 20, 50, 70, 90, Infinity];
const bandNames = ['very low', 'low', 'mid', 'high', 'top', 'peak'];
/** @param {number} value */
const bandOf = value => bandLimits.findIndex(limit => value <= limit);

/** @param {DECompleteCharacterReference} target @param {number} perception */
function perceivedPower(target, perception) {
    let tier = target.apparentTier ?? target.tier;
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
 */
function combatAssessment(observer, opponent, self, other) {
    const ratio = getPowerLevelFromCharacter(observer) / getPowerLevelFromCharacter(opponent);
    const [stronger, weaker] = ratio >= 1 ? [self, other] : [other, self];
    const advantage = Math.max(ratio, 1 / ratio);
    let comparison;
    if (advantage >= 100) comparison = `${stronger} is overwhelmingly more powerful and faces no threat from ${weaker}.`;
    else if (advantage >= 10) comparison = `${stronger} is far more powerful and faces no threat from ${weaker}.`;
    else if (advantage >= 5) comparison = `${stronger} is more powerful and faces at most a minor threat from ${weaker}.`;
    else if (advantage >= 2) comparison = `${stronger} is somewhat more powerful, though ${weaker} poses a small threat.`;
    else if (advantage >= 1.5) comparison = `${stronger} is slightly more powerful, though ${weaker} poses a minor threat.`;
    else if (advantage >= 1.25) comparison = `${stronger} is a bit more powerful, though ${weaker} poses a minor threat.`;
    else comparison = `${self} and ${other} are about equally powerful and pose a threat to each other.`;
    const gap = powerTiers.indexOf(observer.tier) - powerTiers.indexOf(opponent.tier);
    return `${comparison} In unarmed combat, ${self} ${damage(gap)} ${other}, and ${other} ${damage(-gap)} ${self}.`;
}

/**
 * Build the observer's relationship with one character, using the same description
 * contexts and extra information as getInternalDescriptionOfCharacter.
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} observer
 * @param {DECompleteCharacterReference} target
 * @param {DEBond} bond
 * @param {{isConversing: boolean, isPerceivedNearby: boolean, isDead: boolean}} context
 * @returns {Promise<DEPerspectiveCharacter['relationship']>}
 */
export async function buildPerspectiveRelationship(DE, observer, target, bond, { isConversing, isPerceivedNearby, isDead }) {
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

    const selfName = DE.utils.templates.formatCharacterName(observer, observer);
    const otherRef = result.title;
    const perceived = perceivedPower(target, observer.perception);
    const apparentCapability = capability(perceived);
    const actualCapability = capability(target);
    const accuracy = apparentCapability === actualCapability ? 'This is accurate.'
        : `This is inaccurate. In reality, ${otherRef} is ${actualCapability}.`;
    result.combatDynamics = `${selfName} perceives ${otherRef} to be ${apparentCapability}. ${accuracy}`;
    const apparentCombat = combatAssessment(observer, perceived, selfName, otherRef);
    const actualCombat = combatAssessment(observer, target, selfName, otherRef);
    result.combatDynamics += `\n\nIn ${selfName}'s assessment, ${apparentCombat}`;
    result.combatDynamics += apparentCombat === actualCombat ? ' This is accurate.' : `\n\nIn reality, ${actualCombat}`;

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
