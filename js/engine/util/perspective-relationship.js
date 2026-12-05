import { getBondDeclarationFromBondDescription, getObjectiveFamilyBondRelation } from './character-info.js';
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
        bond: 'acquaintance',
        romance: 'none',
        stranger: observer.id !== target.id && bond.isStranger,
        title: DE.utils.templates.formatCharacterName(target, observer, { type: 'definite' }),
        basic: '',
        all: '',
        combatDynamics: '',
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

    const bondLevel = bond.bond;
    const strangerBondLevel = bond.stranger;
    const romanceBondLevel = bond.romance;
    if (observer.bondSystem) {
        const graduation = observer.bondSystem.bondGraduation;
        const romanceGraduation = observer.bondSystem.romanceGraduation;
        const strangerGraduation = observer.bondSystem.strangerGraduation;
        const firstLevels = /** @type {Array<keyof DECharacterBondGraduation>} */ ([
            'bestFriend', 'closeFriend', 'goodFriend', 'friend', 'acquaintance',
            'unpleasant', 'unfriendly', 'antagonistic', 'hostile', 'foe',
        ]);
        const secondLevels = /** @type {Array<keyof DECharacterBondRomanceGraduation>} */ ([
            'veryStrong', 'strong', 'moderate', 'slight',
        ]);
        const thirdLevels = /** @type {Array<keyof DECharacterBondStrangerGraduation>} */ ([
            'bad', 'neutral', 'good'
        ]);
        
        const strangerType = thirdLevels.find(level => strangerBondLevel >= strangerGraduation[level]) || "neutral";
        /**
         * @type {"strangerBad" | "strangerNeutral" | "strangerGood"}
         */
        // @ts-ignore
        const strangerWholeType = "stranger" + strangerType.charAt(0).toUpperCase() + strangerType.slice(1);
        const friendType = firstLevels.find(level => bondLevel >= graduation[level]) ?? 'foe';
        result.bond = bond.isStranger ? strangerWholeType : friendType;
        result.romance = secondLevels.find(level => romanceBondLevel >= romanceGraduation[level]) ?? 'none';
    }

    const effectiveBond = bond ?? {
        towards: target.id,
        bond: 0,
        bond2: 0,
        stranger: true,
        knowsAs: [],
        believesDead: false,
        seesAs: null,
        createdAt: DE.currentTime,
        undoableShifts: {},
    };
    const declaration = getBondDeclarationFromBondDescription(DE, observer, effectiveBond);
    if (effectiveBond.believesDead) result.title += ' (Believes Dead)';
    if (!declaration) return result;

    const familyRelation = getObjectiveFamilyBondRelation(observer, target);
    const templateInfo = {
        char: observer,
        other: target,
        otherFamilyRelation: familyRelation,
        otherRelationship: /** @type {string | null} */ (null),
    };
    const relationshipName = effectiveBond.relationshipNameOverride || declaration.relationshipName;
    let relationship = typeof relationshipName === 'function' ? await relationshipName(templateInfo) : relationshipName;
    if (!relationship && effectiveBond.relationshipNameOverride && declaration.relationshipName) {
        relationship = typeof declaration.relationshipName === 'function'
            ? await declaration.relationshipName(templateInfo) : declaration.relationshipName;
    }
    templateInfo.otherRelationship = relationship || null;
    result.title = DE.utils.templates.formatCharacterName(target, observer, { type: 'definite' })
        + (relationship ? ` (${relationship})` : '')
        + (effectiveBond.believesDead ? ' (Believes Dead)' : '');

    let template = isConversing ? declaration.description : null;
    const isSurroundingAndDead = isPerceivedNearby && isDead;
    const isAround = isPerceivedNearby && !isDead;
    const believesDead = (effectiveBond.believesDead || isSurroundingAndDead) && !isAround;
    if (!isConversing) {
        if (believesDead) {
            template = (isSurroundingAndDead
                ? declaration.descriptionSurroundingDead || declaration.descriptionNonSurroundingDead
                : declaration.descriptionNonSurroundingDead) || null;
        } else {
            template = (isAround ? declaration.descriptionSurroundingNonConversing : declaration.descriptionNotSurrounding) || null;
        }
    }
    const base = (typeof template === 'function' ? await template(templateInfo) : template || '').trim();
    const basic = [base];

    const otherRefCapitalized = DE.utils.templates.formatCharacterName(target, observer, { type: 'definite', capitalize: true });
    /**
     * @type {Array<string>}
     */
    const extra = [];
    if (effectiveBond.knowsAs.length === 0) {
        extra.push(effectiveBond.stranger
            ? `${otherRefCapitalized} is a stranger to ${selfName}, ${selfName} does not know their name.`
            : `${otherRefCapitalized} is an acquaintance to ${selfName}, but ${selfName} does not know their name!`);
    } else if (effectiveBond.stranger) {
        extra.push(`${otherRefCapitalized} is a stranger to ${selfName}, but ${selfName} knows their name and some details about them.`);
    } else {
        extra.push(`${otherRefCapitalized} is known to ${selfName}, ${selfName} knows their name and many details about them.`);
    }
    if (effectiveBond.believesDead) extra.push(`${selfName} believes ${otherRef} to be dead.`);
    if (effectiveBond.knowsAs.length >= 2) {
        const primaryName = effectiveBond.knowsAs.find(name => name.primary) || effectiveBond.knowsAs[0];
        const otherNames = effectiveBond.knowsAs.filter(name => name !== primaryName);
        extra.push(`${selfName} primarily refers to ${otherRef} as ${primaryName.name}${primaryName.nickname ? ' (nickname)' : ''}, but also as: `
            + otherNames.map(name => `${name.name}${name.nickname ? ' (nickname)' : ''}`).join(', '));
    }
    if (familyRelation) extra.push(`${otherRefCapitalized} is ${selfName}'s ${familyRelation}.`);
    
    if (!believesDead) {
        const attraction = DE.utils.bonds.isAttractedToWithReasoning(observer, target.id);
        if (attraction.reasoning) {
            extra.push(`${attraction.reasoning}.`);
        }

        const affection = await declaration.intimacy.openToAffection(observer, target);
        const sex = await declaration.intimacy.openToSex(observer, target);
        const intimateAffection = await declaration.intimacy.openToIntimateAffection(observer, target);
        const valueToWord = { not: 'not', slight: 'slightly', moderate: 'moderately', very: 'very' };
        extra.push((affection.value !== 'not'
            ? `${selfName} is ${valueToWord[affection.value]} receptive to affection from ${otherRef}`
            : `${selfName} is not open to receiving affection from ${otherRef}`)
            + (affection.reason ? `, reason: ${affection.reason}` : ''));
        extra.push((intimateAffection.value !== 'not'
            ? `${selfName} is ${valueToWord[intimateAffection.value]} receptive to intimate romantic affection (${sex.value !== 'not' ? `including sexual acts (${valueToWord[sex.value]})` : 'excluding sexual acts'}) from ${otherRef}`
            : `${selfName} is not receptive to intimate romantic affection from ${otherRef}`)
            + (intimateAffection.reason ? `, reason: ${intimateAffection.reason}` : ''));
        extra.push((sex.value !== 'not'
            ? `${selfName} is ${valueToWord[sex.value]} receptive to sexual acts from ${otherRef}`
            : `${selfName} is not receptive to sexual acts from ${otherRef}`)
            + (sex.reason ? `, reason: ${sex.reason}` : ''));
    }

    result.all = extra.join('\n\n');
    result.basic = basic.join('\n\n');
    return result;
}
