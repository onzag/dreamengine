import { isEquivalentNarration, parseNarration } from "./narration-and-dialogue.js";
import { DEngine } from "../index.js";
import { makeTimestamp, getNameIdentificationForOneCharacterTowardsAnother } from "./messages.js";
import { getWearableFitment, locationPathToMessage } from "./weight-and-volume.js";
import { getWeatherSystemForLocationAndWeather } from "./world.js";
import { getSizeVisibility } from "./visibility.js";
import { generateIntSeedFromString, weightedRandom } from "../../util/random.js";

/** @param {DEObject} deObject @param {DECompleteCharacterReference} character */
export async function getCharacterExactLocation(deObject, character) {
    const db = deObject.database;
    const location = await db.getCharacterLocationAndLocationSlot(character.id);
    const placement = await db.getCharacterPlacement(character.id);
    const parent = placement && "parentId" in placement ? placement : null;
    const path = parent ? await db.getItemPath(parent.parentId) : [];
    const root = path[0]?.placement;
    const itemPath = root?.relation === "slot" ? ["slots", root.slotId, "items"]
        : root && "charId" in root ? ["characters", root.charId, root.relation] : null;
    if (itemPath) {
        for (const step of path) {
            if ("parentId" in step.placement) itemPath.push(step.placement.relation);
            itemPath.push(step.item.id);
        }
    }
    return {
        ...location,
        beingCarriedById: placement?.relation === "carrying" ? placement.charId
            : root && "charId" in root ? root.charId : null,
        accumulatedItems: path.map(step => step.item),
        itemPath,
        item: path.at(-1)?.item ?? null,
        itemPathEnd: parent ? parent.relation + "Characters" : null,
        relativePosition: placement && "relativePosition" in placement ? placement.relativePosition : null,
    };
}

/** @param {DEObject} deObject @param {DECompleteCharacterReference} character */
export async function getAllItemsCharacterIsInsideOf(deObject, character) {
    const position = await getCharacterExactLocation(deObject, character);
    const path = [...(position.itemPath || []), position.itemPathEnd];
    return position.accumulatedItems.filter((item, index) =>
        path[4 + index * 2] === "containing" || path[4 + index * 2] === "containingCharacters");
}

/**
 * @param {DEObject} deObject
 * @param {string} characterId
 * @returns {Promise<boolean>}
 */
export async function isTopNaked(deObject, characterId) {
    const charState = deObject.stateFor[characterId];
    if (!charState) {
        throw new Error(`Character ${characterId} not found in engine state.`);
    }

    const wearingItems = await deObject.database.getWearingItems(characterId);
    for (const item of wearingItems) {
        if (item.wearableProperties?.coversTopNakedness) {
            return false;
        }
    }
    return true;
}

/**
 * @param {DEObject} deObject
 * @param {string} characterId
 * @returns {Promise<boolean>}
 */
export async function isBottomNaked(deObject, characterId) {
    const charState = deObject.stateFor[characterId];
    if (!charState) {
        throw new Error(`Character ${characterId} not found in engine state.`);
    }

    const wearingItems = await deObject.database.getWearingItems(characterId);
    for (const item of wearingItems) {
        if (item.wearableProperties?.coversBottomNakedness) {
            return false;
        }
    }
    return true;
}

/**
 * @param {DEObject} deObject
 * @param {string} characterId
 * @param {boolean} inPerspective
 * @returns {Promise<DESurroundingCharacters>}
 */
export async function getSurroundingCharacters(deObject, characterId, inPerspective) {
    const charState = deObject.stateFor[characterId];
    if (!charState) {
        throw new Error(`Character ${characterId} not found in engine state.`);
    }

    const { location } = await deObject.database.getCharacterLocationAndLocationSlot(characterId);
    /**
     * @type {DESurroundingCharacters}
     */
    const result = {
        deadKnownSomewhatConversing: [],
        deadKnownSomewhatNonConversing: [],
        deadTotalStrangers: [],
        conversing: [],
        knownAndNonConversing: [],
        remotelyConversing: [],
        location,
        totalStrangersSurroundingAndNonConversing: [],
    }

    const conversationInfo = deObject.stateFor[characterId].conversationId ? await deObject.database.getConversation(deObject.stateFor[characterId].conversationId) : null;

    for (const charToCheck of location ? await deObject.database.getAllCharactersAtLocation(location) : []) {
        const charStateToCheck = deObject.stateFor[charToCheck];
        if (charToCheck === characterId) {
            continue;
        }

        if (charStateToCheck.deadEnded && !charStateToCheck.dead) {
            continue;
        }

        if (inPerspective) {
            const canSeeThem = await deObject.utils.characterInfo.canSeeCharacter(charToCheck, characterId);
            if (canSeeThem === "invisible") {
                continue;
            }
        }

        const isConversing = (deObject.stateFor[characterId].conversationId !== null && deObject.stateFor[characterId].conversationId === deObject.stateFor[charToCheck].conversationId) ||
            conversationInfo?.participants.includes(charToCheck);
        if (deObject.bonds[characterId].list.find(b => b.towards === charToCheck)) {
            if (charStateToCheck.dead) {
                if (isConversing) {
                    result.deadKnownSomewhatConversing.push(charToCheck);
                } else {
                    result.deadKnownSomewhatNonConversing.push(charToCheck);
                }
            } else if (!isConversing) {
                result.knownAndNonConversing.push(charToCheck);
            } else {
                result.conversing.push(charToCheck);
            }
        } else {
            if (charStateToCheck.dead) {
                result.deadTotalStrangers.push(charToCheck);
            } else if (!isConversing) {
                result.totalStrangersSurroundingAndNonConversing.push(charToCheck);
            } else {
                result.conversing.push(charToCheck);
            }
        }
    }

    if (conversationInfo) {
        for (const participant of conversationInfo.participants) {
            if (participant !== characterId && !result.conversing.includes(participant) && !result.deadKnownSomewhatConversing.includes(participant) && !result.deadKnownSomewhatNonConversing.includes(participant) && !result.deadTotalStrangers.includes(participant) && !result.knownAndNonConversing.includes(participant) && !result.totalStrangersSurroundingAndNonConversing.includes(participant)) {
                const isDeadEnded = deObject.stateFor[participant].deadEnded && !deObject.stateFor[participant].dead;
                if (!isDeadEnded) {
                    // I mean it must be a remote one if it didn't show up in the local environment
                    result.remotelyConversing.push(participant);
                }
            }
        }
    }

    return result;
}

/**
 * @param {DEObject} deObject 
 * @param {string} characterId 
 */
export function getPowerLevel(deObject, characterId) {
    const character = deObject.characters[characterId];
    if (!character) {
        throw new Error(`Character ${characterId} not found in engine.`);
    }

    return getPowerLevelFromCharacter(character);
}

/**
 * @param {DEObject} deObject 
 * @param {string} characterId 
 */
export function getApparentPowerLevel(deObject, characterId) {
    const character = deObject.characters[characterId];
    if (!character) {
        throw new Error(`Character ${characterId} not found in engine.`);
    }
    return getApparentPowerLevelFromCharacter(character);
}

/**
 * @param {string} tier 
 * @param {number} tierValue 
 */
export function getWhatCanSolo(tier, tierValue) {
    switch (tier) {
        case "insect":
            if (tierValue <= 10) return "barely functional, could be crushed by a light breeze";
            if (tierValue <= 20) return "a weak insect, could maybe bite through a thin leaf";
            if (tierValue <= 50) return "an average insect, could sting or bite a small creature";
            if (tierValue <= 70) return "a strong insect, could carry several times its own weight";
            if (tierValue <= 90) return "an exceptional insect, could overpower other insects and small critters";
            return "the apex of insect potential, as dangerous as a small critter";

        case "critter":
            if (tierValue <= 10) return "a sickly critter, barely able to move, could be overpowered by a strong insect";
            if (tierValue <= 20) return "a weak critter, like a frail mouse, could struggle against a house cat";
            if (tierValue <= 50) return "an average critter, like a rat or squirrel, could fend off other small animals";
            if (tierValue <= 70) return "a strong critter, like an aggressive raccoon, could seriously injure a small child";
            if (tierValue <= 90) return "an exceptional critter, like a large aggressive dog, could overpower a weakened human";
            return "the apex of critter potential, as dangerous as a child in a fight";

        case "human":
            if (tierValue <= 10) return "as strong as a house cat at best";
            if (tierValue <= 20) return "severely weakened, like a paraplegic or someone recovering from a coma, could barely defend themselves";
            if (tierValue <= 50) return "an average human, could hold their own in a bar fight";
            if (tierValue <= 70) return "a fit and trained human, could solo most untrained opponents";
            if (tierValue <= 90) return "peak human condition, like an elite athlete or special forces soldier, could solo several average humans";
            return "the absolute pinnacle of human potential, a once-in-a-generation physical specimen, could solo a small group of trained fighters";

        case "apex":
            if (tierValue <= 10) return "a weakened apex predator, roughly equivalent to a peak human";
            if (tierValue <= 20) return "could bend steel bars with effort, solo a small squad of armed soldiers";
            if (tierValue <= 50) return "could flip a car, shrug off small arms fire, solo a platoon of soldiers";
            if (tierValue <= 70) return "could punch through concrete walls, solo an armored vehicle";
            if (tierValue <= 90) return "could tear through reinforced steel, tank explosions, solo a small military unit";
            return "the peak of apex power, could level a small building with raw force";

        case "street_level":
            if (tierValue <= 10) return "could demolish a wall with a punch, dangerous to a small squad";
            if (tierValue <= 20) return "could wreck a building floor, tank heavy weapons fire";
            if (tierValue <= 50) return "could level a building, solo a heavily armed response team";
            if (tierValue <= 70) return "could demolish a city block with sustained effort, shrug off military-grade weapons";
            if (tierValue <= 90) return "could annihilate several city blocks, tank tank shells and missiles";
            return "the peak of street-level power, an unstoppable urban combatant, a one-person army";

        case "block_level":
            if (tierValue <= 10) return "could destroy a city block in one strike";
            if (tierValue <= 20) return "could flatten multiple city blocks, tank artillery barrages";
            if (tierValue <= 50) return "could devastate a small neighborhood, shrug off bunker busters";
            if (tierValue <= 70) return "could obliterate a large neighborhood, solo a battalion";
            if (tierValue <= 90) return "could wipe out a small district, conventional military is pointless";
            return "the peak of block-level power, a walking natural disaster for any urban area";

        case "city_level":
            if (tierValue <= 10) return "could level a small town with sustained effort";
            if (tierValue <= 20) return "could destroy a mid-sized city, tank tactical weapons";
            if (tierValue <= 50) return "could annihilate a large city in a single engagement";
            if (tierValue <= 70) return "could wipe a major metropolitan area off the map";
            if (tierValue <= 90) return "could devastate a mega-city and its surrounding regions";
            return "the peak of city-level power, could reduce an entire urban sprawl to ash in moments";

        case "country_level":
            if (tierValue <= 10) return "could devastate a small country, rendering it uninhabitable";
            if (tierValue <= 20) return "could obliterate a mid-sized nation with sustained effort";
            if (tierValue <= 50) return "could wipe a large country off the map";
            if (tierValue <= 70) return "could annihilate multiple nations in a single campaign";
            if (tierValue <= 90) return "could reshape the geography of an entire subcontinent";
            return "the peak of country-level power, entire nations are nothing, could threaten a continent";

        case "continental":
            if (tierValue <= 10) return "could crack a continent with sustained effort";
            if (tierValue <= 20) return "could split a continent in half, cause extinction-level tectonic events";
            if (tierValue <= 50) return "could shatter a continent and boil the surrounding oceans";
            if (tierValue <= 70) return "could devastate multiple continents, alter the planet's rotation";
            if (tierValue <= 90) return "could render an entire hemisphere uninhabitable";
            return "the peak of continental power, could scour the surface of a planet clean";

        case "planetary":
            if (tierValue <= 10) return "could crack a planet's crust, cause global extinction";
            if (tierValue <= 20) return "could shatter a small planet or moon";
            if (tierValue <= 50) return "could destroy an Earth-sized planet";
            if (tierValue <= 70) return "could obliterate a gas giant";
            if (tierValue <= 90) return "could destroy multiple planets in rapid succession";
            return "the peak of planetary power, planets are toys, approaching stellar threat";

        case "stellar":
            if (tierValue <= 10) return "could destabilize a star, cause a supernova";
            if (tierValue <= 20) return "could destroy a star in a single blast";
            if (tierValue <= 50) return "could obliterate entire solar systems";
            if (tierValue <= 70) return "could wipe out multiple star systems, collapse nebulae";
            if (tierValue <= 90) return "could devastate a significant portion of a galaxy's arm";
            return "the peak of stellar power, star systems blink out of existence at their whim";

        case "galactic":
            if (tierValue <= 10) return "could devastate a dwarf galaxy";
            if (tierValue <= 20) return "could tear apart a mid-sized galaxy";
            if (tierValue <= 50) return "could annihilate a galaxy the size of the Milky Way";
            if (tierValue <= 70) return "could obliterate galaxy clusters";
            if (tierValue <= 90) return "could wipe out galaxy superclusters, reshape cosmic filaments";
            return "the peak of galactic power, galaxies are dust motes, approaching universal threat";

        case "universal":
            if (tierValue <= 10) return "could unravel the fabric of a localized region of spacetime";
            if (tierValue <= 20) return "could collapse a significant portion of a universe";
            if (tierValue <= 50) return "could destroy an entire universe";
            if (tierValue <= 70) return "could annihilate a universe and its underlying dimensional framework";
            if (tierValue <= 90) return "could threaten multiple universes, tear holes between realities";
            return "the peak of universal power, a walking apocalypse for any single reality, approaching multiversal threat";

        case "multiversal":
            if (tierValue <= 10) return "could destroy multiple universes simultaneously";
            if (tierValue <= 20) return "could collapse entire branches of the multiverse";
            if (tierValue <= 50) return "could annihilate vast swathes of the multiverse, rewrite the laws of physics across realities";
            if (tierValue <= 70) return "could obliterate most of the known multiverse";
            if (tierValue <= 90) return "could threaten the entirety of the multiverse, only other multiversal beings pose a challenge";
            return "the peak of multiversal power, the multiverse trembles, approaching true omnipotence";

        case "limitless":
            if (tierValue <= 10) return "transcends the multiverse, could erase all of existence with effort";
            if (tierValue <= 20) return "could rewrite the fundamental constants of all realities simultaneously";
            if (tierValue <= 50) return "omnipotent within any conceivable framework, bound only by self-imposed limitations";
            if (tierValue <= 70) return "beyond any conventional scale, existence and nonexistence bend to their will";
            if (tierValue <= 90) return "functionally omnipotent, omniscient, and omnipresent with near-zero limitations";
            return "true limitless power, absolute perfection, nothing exists that could challenge them in any conceivable way";

        default:
            return "unknown power tier";
    }
}

const powerLevelBaseMultipliers = {
    "insect": 1,
    "critter": 2,
    "human": 3,
    "apex": 4,
    "street_level": 5,
    "block_level": 6,
    "city_level": 7,
    "country_level": 8,
    "continental": 9,
    "planetary": 10,
    "stellar": 11,
    "galactic": 12,
    "universal": 13,
    "multiversal": 14,
    "limitless": 15
};

/** Tiers in ascending power order. */
export const powerTiers = /** @type {DECharacterTier[]} */ (Object.keys(powerLevelBaseMultipliers));

/**
 * @param {Pick<DECompleteCharacterReference, 'tier' | 'tierValue'>} character
 */
export function getPowerLevelFromCharacter(character) {
    const powerLevel = (character.tierValue || 1) * (10 ** (powerLevelBaseMultipliers[character.tier] || 1));
    return powerLevel;
}

/**
 * @param {DECompleteCharacterReference} character
 */
export function getApparentPowerLevelFromCharacter(character) {
    const apparentPowerLevel = ((typeof character.apparentTierValue === "number" ? character.apparentTierValue : character.tierValue) || 1) * (10 ** (powerLevelBaseMultipliers[character.apparentTier || character.tier] || 1));
    return apparentPowerLevel;
}

/**
 * @param {DEObject} deObject
 * @param {DECompleteCharacterReference} character 
 * @param {DECompleteCharacterReference} inPerspectiveCharacter
 * @returns {Promise<DECharacterPerception>}
 */
export async function whatCanTheyMakeOfAnotherCharacter(deObject, character, inPerspectiveCharacter) {
    /**
     * number from 0 to 1, regarding how perceptive the character is
     */
    const inPerspectiveCharacterPerception = inPerspectiveCharacter.perception;

    let inPerspectiveCharacterBlindness = inPerspectiveCharacter.blindness || "no";
    if (inPerspectiveCharacter.id === character.id) {
        // force a character to not be blind to themselves, even if they are blind, for the purposes of this function.
        inPerspectiveCharacterBlindness = "no";
    }

    let canTellStates = true;
    let canTellNakedness = true;
    /**
     * @type {"YES" | "NO_BECAUSE_BAD_VISION"}
     */
    let canTellDetailsOfClothingOrCarriedItems = "YES";
    let canTellSpecies = true;

    let canTellGender = true;
    let canTellHeight = true;
    let canTellWeight = true;

    let canTellActiveEmotions = true;

    /**
     * @type {"YES" | "NO_BECAUSE_BAD_VISION"}
     */
    let canTellOtherCarriedCharacters = "YES";

    const hasPerfectPerception = inPerspectiveCharacterPerception >= 1 ||
        character.id === inPerspectiveCharacter.id ||
        inPerspectiveCharacterBlindness === "partial-good" ||
        inPerspectiveCharacterBlindness === "no"; // a character can always tell their own details, even if they are blind or have low perception
    const hasHighPerception = (inPerspectiveCharacterPerception >= 0.75 || inPerspectiveCharacterBlindness === "partial-good" || inPerspectiveCharacterBlindness === "no") && !hasPerfectPerception;
    const hasLowPerception = inPerspectiveCharacterPerception < 0.5 && !hasPerfectPerception;
    const hasMediumPerception = inPerspectiveCharacterPerception >= 0.5 && inPerspectiveCharacterPerception < 0.75 && !hasPerfectPerception;

    const isConversingWithThem = deObject.stateFor[character.id].conversationId && deObject.stateFor[character.id].conversationId === deObject.stateFor[inPerspectiveCharacter.id].conversationId;

    const stateForCharacter = deObject.stateFor[character.id];
    if (!stateForCharacter) {
        throw new Error(`Character ${character.id} not found in engine state.`);
    }

    const beingCarried = (await deObject.database.getCharactersCarriedByCharacter(character.id)).find(c => c.id === inPerspectiveCharacter.id);

    if (inPerspectiveCharacterBlindness === "full") {
        canTellStates = false;
        canTellNakedness = false;
        canTellDetailsOfClothingOrCarriedItems = "NO_BECAUSE_BAD_VISION";
        canTellOtherCarriedCharacters = "NO_BECAUSE_BAD_VISION";
        canTellSpecies = false;
        canTellGender = false;
        canTellHeight = false;
        canTellWeight = false;

        if (isConversingWithThem && !character.voices.base.mute) {
            canTellGender = true;
        }

        if (hasLowPerception || !isConversingWithThem) {
            canTellActiveEmotions = false;
        } else {
            canTellActiveEmotions = true;
        }
    } else if (inPerspectiveCharacterBlindness === "partial-bad") {
        if (hasLowPerception) {
            canTellStates = false;
            canTellNakedness = false;
            canTellDetailsOfClothingOrCarriedItems = "NO_BECAUSE_BAD_VISION";
            canTellOtherCarriedCharacters = "NO_BECAUSE_BAD_VISION";
            canTellGender = false;
            canTellHeight = false;
            canTellWeight = false;
            canTellActiveEmotions = false;
        } else if (hasMediumPerception) {
            canTellStates = false;
            canTellDetailsOfClothingOrCarriedItems = "NO_BECAUSE_BAD_VISION";
        } else {
            // their perception is high enough that they can make out the standard short description of the character in all details, even if they are partially blind.
        }

        // partial-good is too good of a vision in this design, so it is treated the same as no blindness.
    } else {
        // just good
    }

    if (beingCarried) {
        canTellHeight = true;
        canTellNakedness = true;
        canTellSpecies = true;
        canTellOtherCarriedCharacters = "YES";
    }

    return {
        canTellStates,
        canTellNakedness,
        canTellDetailsOfClothingOrCarriedItems,
        canTellOtherCarriedCharacters,
        canTellSpecies,
        canTellGender,
        canTellHeight,
        canTellWeight,
        hasLowPerception,
        hasMediumPerception,
        hasHighPerception,
        hasPerfectPerception,
        canTellActiveEmotions,
    };
}

/**
 * @param {DELocation | DELocationSlot} location
 * @param {DECompleteCharacterReference} inPerspectiveCharacter
 */
export function whatCanTheyMakeOfALocation(location, inPerspectiveCharacter) {
    const inPerspectiveCharacterPerception = inPerspectiveCharacter.perception;

    const hasHighPerception = inPerspectiveCharacterPerception >= 0.75 || inPerspectiveCharacter.blindness === "partial-good" || inPerspectiveCharacter.blindness === "no";
    const hasLowPerception = inPerspectiveCharacterPerception < 0.5 && !hasHighPerception;
    const hasMediumPerception = inPerspectiveCharacterPerception >= 0.5 && inPerspectiveCharacterPerception < 0.75 && !hasHighPerception;

    let cantSee = false;
    if (inPerspectiveCharacter.blindness === "full") {
        cantSee = true;
    } else if (inPerspectiveCharacter.blindness === "partial-bad") {
        if (hasLowPerception) {
            cantSee = true;
        } else if (hasMediumPerception) {
            cantSee = false;
        } else {
            // their perception is high enough that they can make out the standard short description of the location in all details, even if they are partially blind.
            cantSee = false;
        }
    }
    return {
        cantSee,
        hasLowPerception,
        hasMediumPerception,
        hasHighPerception,
    };
}

/**
 * Siblings have the same location and visibility barriers. Reuse this context
 * when walking a whole group for a perspective.
 * @param {DEObject} DE
 * @param {DEItem} item
 * @param {DECompleteCharacterReference} observer
 */
export async function getItemContext(DE, item, observer) {
    const path = await DE.database.getItemPath(item.id);
    const root = path[0]?.placement;
    const holder = root && "charId" in root ? root.charId : null;
    const state = holder ? DE.stateFor[holder] : null;
    const { location } = await DE.database.getItemLocationAndLocationSlot(item.id);
    const exact = await getCharacterExactLocation(DE, observer);
    return {
        observerLocation: exact.location,
        observerSlot: exact.locationSlot,
        present: !!location && location === exact.location && !(state?.deadEnded && !state.dead),
        carried: holder === observer.id,
        touching: new Set(exact.accumulatedItems.map(item => item.id)),
        blocked: path.some((step, i) => path[i + 1]?.placement.relation === "containing" && hidesContents(step.item)),
    };
}

/** @param {DEItem} item */
export function hidesContents(item) {
    return !!item.containerProperties?.openable && !item.state.opened && !item.containerProperties.canSeeContentsFromOutside;
}

/**
 * @param {DEItem} item
 * @param {DECompleteCharacterReference} observer
 * @param {Awaited<ReturnType<typeof getItemContext>>} context
 * @returns {DEVisibility}
 */
export function itemVisibility(item, observer, context) {
    if (!context.present) return "invisible";
    const size = getSizeVisibility(item.volumeLiters, observer);
    if (context.carried || context.touching.has(item.id)) return size === "invisible" ? "perceived" : size;
    return context.blocked ? "invisible" : size;
}

/**
 * @param {DEObject} deObject
 * @param {DEItem} item
 * @param {DECompleteCharacterReference} inPerspectiveCharacter
 * @param {Awaited<ReturnType<typeof getItemContext>>} [context]
 * @returns {Promise<DEItemPerception>}
 */
export async function whatCanTheyMakeOfAnItem(deObject, item, inPerspectiveCharacter, context) {
    const visibility = getSizeVisibility(item.volumeLiters, inPerspectiveCharacter);
    context ??= await getItemContext(deObject, item, inPerspectiveCharacter);
    const theyAreAwareOfTheItemByVirtueOfCarryingOrWearingIt = context.carried;
    const theyAreAwareOfTheItemByVirtueOfBeingInsideOrAtopIt = context.touching.has(item.id);
    const theyAreAwareOfTheItemInGeneral = theyAreAwareOfTheItemByVirtueOfCarryingOrWearingIt || theyAreAwareOfTheItemByVirtueOfBeingInsideOrAtopIt;

    const canTellTheirExactDescription = visibility === "visible" || theyAreAwareOfTheItemInGeneral;
    const canTellTheirVolume = visibility === "perceived" || visibility === "visible" || theyAreAwareOfTheItemInGeneral;
    const canTellTheirWeight = visibility === "perceived" || visibility === "visible" || theyAreAwareOfTheItemInGeneral;

    const inPerspectiveCharacterPerception = inPerspectiveCharacter.perception;

    const hasHighPerception = inPerspectiveCharacterPerception >= 0.75 || theyAreAwareOfTheItemInGeneral ||
        inPerspectiveCharacter.blindness === "partial-good" || inPerspectiveCharacter.blindness === "no";
    const hasLowPerception = inPerspectiveCharacterPerception < 0.5 && !hasHighPerception;
    const hasMediumPerception = inPerspectiveCharacterPerception >= 0.5 && inPerspectiveCharacterPerception < 0.75 && !hasHighPerception;

    /**
     * @type {"YES" | "NO" | "NO_BECAUSE_CLOSED" | "NO_BECAUSE_BAD_VISION" | "NOT_A_CONTAINER"}
     */
    const canSeeContents = !item.containerProperties ? "NOT_A_CONTAINER" : (theyAreAwareOfTheItemInGeneral ? "YES" : (item.containerProperties.canSeeContentsFromOutside ? (
        (visibility === "perceived" || visibility === "invisible") ? "NO_BECAUSE_BAD_VISION" : "YES"
    ) : (
        item.containerProperties.openable ? (item.state.opened ? "YES" : "NO_BECAUSE_CLOSED") : "NO"
    )));

    const canSeeOntop = theyAreAwareOfTheItemInGeneral ? "YES" : (visibility === "perceived" || visibility === "invisible" ? "NO_BECAUSE_BAD_VISION" : "YES");

    return {
        isItemCarriedOrWornByCharacter: theyAreAwareOfTheItemByVirtueOfCarryingOrWearingIt,
        canTellTheirExactDescription,
        canTellTheirVolume,
        canTellTheirWeight,
        canSeeContents,
        canSeeOntop,
        hasLowPerception,
        hasMediumPerception,
        hasHighPerception,
    }
}

/**
 * @param {DEObject} deObject 
 * @param {DECompleteCharacterReference} character 
 * @param {DECompleteCharacterReference} inPerspectiveCharacter
 * @returns {Promise<DEPerceivedGender | null>}
 */
export async function getPerceivedGenderOfCharacterFromPerspective(deObject, character, inPerspectiveCharacter) {
    const bond = deObject.bonds[inPerspectiveCharacter.id].list.find(b => b.towards === character.id);

    if (bond && bond.seesAsGender) {
        return bond.seesAsGender;
    }

    if (character.id === inPerspectiveCharacter.id) {
        return {
            origin: "knowledge",
            genderAppearance: character.genderAppearance <= 0.25 ? "male" : (character.genderAppearance >= 0.75 ? "female" : "ambiguous"),
            pronouns: character.pronouns,
            sex: character.sex,
        };
    }

    const whatCanTheyMakeOf = await whatCanTheyMakeOfAnotherCharacter(deObject, character, inPerspectiveCharacter);

    if (whatCanTheyMakeOf.canTellGender) {
        let genderAppearanceToUse = character.genderAppearance;

        if (character.speciesType === "humanoid" && inPerspectiveCharacter.speciesType === "humanoid") {
            // If both characters are humanoid, use the genderAppearance of the character for the check
        } else if (character.species !== inPerspectiveCharacter.species) {
            // If the species are different, use the genderAppearanceByExternals of the character for the check
            genderAppearanceToUse = character.genderAppearanceByExternals ?? 0.5; // default to 0.5 if undefined
        }

        // first impression total stranger
        const alwaysMale = genderAppearanceToUse <= 0.25;
        const alwaysFemale = genderAppearanceToUse >= 0.75;

        const perfectlyMale = genderAppearanceToUse === 0;
        const perfectlyFemale = genderAppearanceToUse === 1;
        const canTellActualSex = whatCanTheyMakeOf.hasPerfectPerception ? true : (whatCanTheyMakeOf.hasHighPerception && !perfectlyMale && character.sex !== "male") || (whatCanTheyMakeOf.hasHighPerception && !perfectlyFemale && character.sex !== "female");
        const perceivedSex = canTellActualSex ? character.sex : (genderAppearanceToUse <= 0.5 ? "male" : "female");

        if (alwaysMale) {
            return {
                origin: "perception",
                genderAppearance: "male",
                pronouns: "male",
                sex: perceivedSex,
            };
        }
        if (alwaysFemale) {
            return {
                origin: "perception",
                genderAppearance: "female",
                pronouns: "female",
                sex: perceivedSex,
            };
        }

        /**
         * @type {"male" | "female" | "ambiguous" | null}
         */
        const rolledDice = weightedRandom(
            ["male", "female", "ambiguous"],
            (item) => {
                if (item === "male") {
                    return 1 + (genderAppearanceToUse < 0.4 ? 1 : 0);
                }
                if (item === "female") {
                    return 1 + (genderAppearanceToUse > 0.6 ? 1 : 0);
                }
                return 1;
            },
            generateIntSeedFromString(1, character.id + inPerspectiveCharacter.id + "genderAppearance")
        );

        if (rolledDice) {
            return {
                origin: "perception",
                genderAppearance: rolledDice,
                pronouns: rolledDice,
                sex: perceivedSex,
            };
        }
    }
    return null;
}

/**
 * @param {DEObject} deObject 
 * @param {string} characterId
 * @param {string} inPerspectiveOfCharacterId
 * @param {boolean} onlyBasics
 * @param {boolean} hideCurrentPosture
 * @returns {Promise<{
 *    description: string,
 *    descriptionForUser: string,
 * }>}
 */
export async function getExternalDescriptionOfCharacter(deObject, characterId, inPerspectiveOfCharacterId, onlyBasics = false, hideCurrentPosture = false) {
    const character = deObject.characters[characterId];
    if (!character) {
        throw new Error(`Character ${characterId} not found.`);
    }
    const characterState = deObject.stateFor[characterId];
    if (!characterState) {
        throw new Error(`Character state for ${characterId} not found.`);
    }

    const characterIsDead = characterState.dead || false;

    const inPerspectiveCharacter = deObject.characters[inPerspectiveOfCharacterId];

    /**
     * @type {Array<[number, number]>}
     */
    const finalDescriptionForUserRanges = [];

    if (!inPerspectiveCharacter) {
        throw new Error(`Character ${inPerspectiveOfCharacterId} not found.`);
    }

    let inPerspectiveCharacterBlindness = inPerspectiveCharacter.blindness || "no";
    if (inPerspectiveOfCharacterId === characterId) {
        // force a character to not be blind to themselves, even if they are blind, for the purposes of this function.
        inPerspectiveCharacterBlindness = "no";
    }

    const inPerspectiveCharacterName = getNameIdentificationForOneCharacterTowardsAnother(deObject, inPerspectiveCharacter, inPerspectiveCharacter);
    const selfCharacterName = deObject.utils.templates.formatCharacterName(character, inPerspectiveCharacter, {
        capitalize: true,
        type: "definite",
    });

    const characterSpecies = characterIsDead ? "dead " + character.species : character.species;
    let characterSpeciesType = character.speciesType;

    const sameSpeciesAsPerspective = characterSpecies === inPerspectiveCharacter.species;

    const characterSpeciesFromPerspective = sameSpeciesAsPerspective && !characterIsDead ? "fellow " + characterSpecies : characterSpecies;

    const descriptionsOfSpeciesType = {
        "humanoid": characterIsDead ? "a deceased humanoid creature" : "a humanoid creature",
        "feral": characterIsDead ? "a deceased feral creature or beast" : "a feral creature or beast",
        "animal": characterIsDead ? "a deceased animal" : "an animal",
    }

    const whatCanTheyMakeOf = await whatCanTheyMakeOfAnotherCharacter(deObject, character, inPerspectiveCharacter);

    // we will not use this because we are assuming awareness, canSeeCharacter is used for non-aware
    // surrounding characters

    let finalDescription = "";
    if (inPerspectiveCharacterBlindness === "full") {
        if (whatCanTheyMakeOf.hasLowPerception) {
            finalDescription = inPerspectiveCharacterName + " is completely blind and cannot see them.";
        } else {
            // If the character is partially perceptive and the character is not the same species, they can sense the species but not the gender or type.
            if (characterSpecies === "human") {
                finalDescription = inPerspectiveCharacterName + " is completely blind, but senses they are a " + characterSpeciesFromPerspective + ".";
            } else {
                finalDescription = inPerspectiveCharacterName + " is completely blind, but senses they are a " + characterSpeciesFromPerspective + ", " + (descriptionsOfSpeciesType[characterSpeciesType] || "") + ".";
            }
        }
    } else if (inPerspectiveCharacterBlindness === "partial-bad") {
        if (whatCanTheyMakeOf.hasLowPerception) {
            finalDescription = inPerspectiveCharacterName + "'s vision is severely impaired and cannot see them clearly only figuring out they are a " + characterSpeciesFromPerspective + ".";
        } else if (whatCanTheyMakeOf.hasMediumPerception) {
            if (characterSpecies === "human") {
                finalDescription = inPerspectiveCharacterName + "'s vision is severely impaired, but they can make out some details, figuring out they are a " + characterSpeciesFromPerspective + ".";
            } else {
                finalDescription = inPerspectiveCharacterName + "'s vision is severely impaired, but they can make out some details, figuring out they are a " + characterSpeciesFromPerspective + ", " + (descriptionsOfSpeciesType[characterSpeciesType] || "") + ".";
            }
        } else {
            // their perception is high enough that they can make out the standard short description of the character in all details, even if they are partially blind.
            finalDescription = character.shortDescription;
            if (!finalDescription.endsWith(".")) {
                finalDescription += ".";
            }
        }

        // partial-good is too good of a vision in this design, so it is treated the same as no blindness.
    } else {
        if (characterIsDead) {
            finalDescription = inPerspectiveCharacterName + " is deceased, and can be described as " + character.shortDescription;
        } else {
            finalDescription = character.shortDescription;
        }

        if (!finalDescription.endsWith(".")) {
            finalDescription += ".";
        }
    }

    const perceivedGenderStuffs = await getPerceivedGenderOfCharacterFromPerspective(deObject, character, inPerspectiveCharacter);
    if (perceivedGenderStuffs) {
        const verb = perceivedGenderStuffs.origin === "knowledge" ? "is known to be" : "appears to be";
        const verb2 = perceivedGenderStuffs.origin === "knowledge" ? "is actually" : "appears to be";
        const verb3 = perceivedGenderStuffs.origin === "knowledge" ? "has" : "appears to have";
        if (perceivedGenderStuffs.genderAppearance === perceivedGenderStuffs.sex) {
            finalDescription += ` ${selfCharacterName} ${verb} of ${perceivedGenderStuffs.genderAppearance} gender and sex.`;
        } else {
            if (perceivedGenderStuffs.sex !== "none" && perceivedGenderStuffs.sex !== "intersex") {
                finalDescription += ` ${selfCharacterName} ${verb} of ${perceivedGenderStuffs.genderAppearance} gender, but ${verb2} of ${perceivedGenderStuffs.sex} sex.`;
            } else if (perceivedGenderStuffs.sex === "intersex") {
                finalDescription += ` ${selfCharacterName} ${verb} of ${perceivedGenderStuffs.genderAppearance} gender, but ${verb2} intersex.`;
            } else if (perceivedGenderStuffs.sex === "none") {
                finalDescription += ` ${selfCharacterName} ${verb} of ${perceivedGenderStuffs.genderAppearance} gender, and ${verb3} no biological sex.`;
            }
        }

        const pronounInfo = ` Use ${perceivedGenderStuffs.pronouns === "male" ? "he/him" : (
            perceivedGenderStuffs.pronouns === "female" ? "she/her" : (
                perceivedGenderStuffs.pronouns === "ambiguous" ? "they/them" : "it/its"
            ))} pronouns.`;

        finalDescriptionForUserRanges.push([finalDescription.length, pronounInfo.length]);

        finalDescription += pronounInfo;
    }

    if (whatCanTheyMakeOf.canTellStates) {
        let maxStateDominance = 0;
        for (const state of characterState.states) {
            const stateInfo = character.stateDefinitions[state.state];
            let dominanceOfThisState = stateInfo.dominance;
            if (state.relieving && typeof stateInfo.dominanceAfterRelief === "number") {
                dominanceOfThisState = stateInfo.dominanceAfterRelief;
            }
            if (dominanceOfThisState > maxStateDominance) {
                maxStateDominance = dominanceOfThisState;
            }
        }

        for (const state of characterState.states) {
            const stateInfo = character.stateDefinitions[state.state];

            if (characterIsDead && !stateInfo.remainsAfterDeath) {
                continue;
            }

            let dominanceOfThisState = stateInfo.dominance;
            if (state.relieving && typeof stateInfo.dominanceAfterRelief === "number") {
                dominanceOfThisState = stateInfo.dominanceAfterRelief;
            }

            if (dominanceOfThisState < maxStateDominance && stateInfo.doNotIgnoreDominanceWhenInjectingExternalDescription) {
                continue;
            }

            let toAdd = "";
            if (stateInfo.relieving) {
                if (stateInfo.relievingGeneralCharacterExternalDescriptionInjection) {
                    if (typeof stateInfo.relievingGeneralCharacterExternalDescriptionInjection === "string") {
                        toAdd = stateInfo.relievingGeneralCharacterExternalDescriptionInjection;
                    } else {
                        toAdd = await stateInfo.relievingGeneralCharacterExternalDescriptionInjection({
                            char: character,
                            causes: state.causes,
                        });
                    }
                }
            } else {
                if (stateInfo.generalCharacterExternalDescriptionInjection) {
                    if (typeof stateInfo.generalCharacterExternalDescriptionInjection === "string") {
                        toAdd = stateInfo.generalCharacterExternalDescriptionInjection;
                    } else {
                        toAdd = await stateInfo.generalCharacterExternalDescriptionInjection({
                            char: character,
                            causes: state.causes,
                        });
                    }
                }
            }


            toAdd = toAdd.trim();
            if (toAdd) {
                if (!toAdd.endsWith(".")) {
                    toAdd += ".";
                }
                finalDescription += " " + toAdd;
            }
        }
    }

    if (whatCanTheyMakeOf.canTellNakedness) {
        const wearing = await deObject.database.getWearingItems(characterId);
        const topNaked = !wearing.some(item => item.wearableProperties?.coversTopNakedness);
        const bottomNaked = !wearing.some(item => item.wearableProperties?.coversBottomNakedness);

        if (topNaked && character.shortDescriptionTopNakedAdd) {
            const lowercaseFirstLetter = character.shortDescriptionTopNakedAdd.charAt(0).toLowerCase();
            const restOfString = character.shortDescriptionTopNakedAdd.slice(1);
            finalDescription += ` Not wearing any clothes on the upper body, ${lowercaseFirstLetter + restOfString}`;
            if (!finalDescription.endsWith(".")) {
                finalDescription += ".";
            }
        } else if (topNaked) {
            finalDescription += ` Not wearing any clothes on the upper body.`;
        }

        if (bottomNaked && character.shortDescriptionBottomNakedAdd) {
            const lowercaseFirstLetter = character.shortDescriptionBottomNakedAdd.charAt(0).toLowerCase();
            const restOfString = character.shortDescriptionBottomNakedAdd.slice(1);
            finalDescription += ` Not wearing any clothes on the lower body, ${lowercaseFirstLetter + restOfString}`;
            if (!finalDescription.endsWith(".")) {
                finalDescription += ".";
            }
        } else if (bottomNaked) {
            finalDescription += ` Not wearing any clothes on the lower body.`;
        }

        const hasItemsCoveringBottomNakenessThatAreNotUnderwear = wearing.some(item => item.wearableProperties && item.wearableProperties.coversBottomNakedness && !item.wearableProperties.underwear);
        const hasItemsCoveringTopNakenessThatAreNotUnderwear = wearing.some(item => item.wearableProperties && item.wearableProperties.coversTopNakedness && !item.wearableProperties.underwear);

        if (wearing.length > 0) {
            if (whatCanTheyMakeOf.canTellDetailsOfClothingOrCarriedItems === "YES") {
                const visibleWornItems = wearing.filter(item => {
                    if (!item.wearableProperties) {
                        return false;
                    }

                    if (!item.wearableProperties.underwear) {
                        return true;
                    }

                    const isVisibleAtBottom = item.wearableProperties.coversBottomNakedness && !hasItemsCoveringBottomNakenessThatAreNotUnderwear;
                    const isVisibleAtTop = item.wearableProperties.coversTopNakedness && !hasItemsCoveringTopNakenessThatAreNotUnderwear;

                    return isVisibleAtBottom || isVisibleAtTop;
                });
                finalDescription += " Wearing " + deObject.utils.templates.formatAnd(await Promise.all(visibleWornItems.map(async item =>
                    await deObject.utils.templates.formatItemName(item) + " - " + item.description + " (" +
                    (await getWearableFitment(deObject, item, characterId)).fitment + ")"))) + ".";
            } else {
                finalDescription += " Wearing some clothes and accessories, but cannot make out the details of what they are wearing.";
            }
        } else {
            finalDescription += " Completely naked, without clothes or accessories.";
        }
    }

    const characterExactLocation = await getCharacterExactLocation(deObject, character);

    if (!onlyBasics) {
        const carrying = await deObject.database.getCarryingItems(characterId);
        if (carrying.length > 0) {
            if (whatCanTheyMakeOf.canTellDetailsOfClothingOrCarriedItems === "YES") {
                finalDescription += " Carrying " + deObject.utils.templates.formatAnd(await Promise.all(carrying.map(async item =>
                    await deObject.utils.templates.formatItemName(item) + " - " + item.description))) + ".";
            } else {
                if (inPerspectiveCharacterBlindness === "full" || inPerspectiveCharacterBlindness === "partial-bad") {
                    finalDescription += " Appears to be carrying some items, but cannot make out the details of what it is.";
                } else {
                    finalDescription += " Carrying some items, but cannot make out the details of what they are.";
                }
            }
        } else {
            if (whatCanTheyMakeOf.canTellDetailsOfClothingOrCarriedItems === "YES") {
                finalDescription += " Not carrying any items.";
            } else {
                // nothing.
            }
        }

        if (characterExactLocation.beingCarriedById) {
            // if (whatCanTheyMakeOf.canTellDetailsOfClothingOrCarriedItems) {
            finalDescription += ` Being carried by ${deObject.utils.templates.formatCharacterName(characterExactLocation.beingCarriedById, inPerspectiveCharacter, {
                type: "definite",
            })}.`;
            // } else {
            //     finalDescription += ` Being carried by someone, but cannot make out the details of who it is.`;
            // }
        }

        const carriedCharacters = await deObject.database.getCharactersCarriedByCharacter(characterId);
        if (carriedCharacters.length > 0) {
            finalDescription += ` Carrying characters: ` + deObject.utils.templates.formatAnd(carriedCharacters.map((v) => {
                const carriedChar = deObject.characters[v.id];
                return getNameIdentificationForOneCharacterTowardsAnother(deObject, inPerspectiveCharacter, carriedChar);
            })) + ".";
        }
    }

    if (whatCanTheyMakeOf.canTellActiveEmotions) {
        const primaryEmotion = deObject.stateFor[characterId].primaryEmotion;
        const emotionalRange = deObject.stateFor[characterId].emotionalRange;
        if (primaryEmotion !== "neutral") {
            if (primaryEmotion && emotionalRange.length === 0) {
                finalDescription += ` ${selfCharacterName} appears to be ${primaryEmotion}.`;
            } else if (primaryEmotion && emotionalRange.length > 0) {
                finalDescription += ` ${selfCharacterName} appears to be primarily ${primaryEmotion}, but also ${deObject.utils.templates.formatAnd(emotionalRange)}.`;
            }
        }
    }

    if (whatCanTheyMakeOf.canTellWeight && Number.isFinite(character.weightKg) && character.weightKg >= 0) {
        const weightKg = character.weightKg;
        const estimateKg = Number(weightKg.toPrecision(2));
        const scale = estimateKg >= 1000 ? 1000 : estimateKg < 1 ? 0.001 : 1;
        const unit = scale === 1000 ? "metric ton" : scale === 1 ? "kilogram" : "gram";
        const amount = Number((estimateKg / scale).toPrecision(2));
        finalDescription += ` ${selfCharacterName} appears to weigh about ${amount} ${unit}${amount === 1 ? "" : "s"}`;

        const observerWeightKg = inPerspectiveCharacter.weightKg;
        if (characterId !== inPerspectiveOfCharacterId && Number.isFinite(observerWeightKg) && observerWeightKg > 0) {
            const comparison = describeRelativeMeasurement(weightKg / observerWeightKg, "weight");
            finalDescription += `, ${comparison} ${inPerspectiveCharacterName}`;
        }
        finalDescription += ".";
    }

    const heightCm = character.heightCm;
    if (whatCanTheyMakeOf.canTellHeight && Number.isFinite(heightCm) && heightCm > 0) {
        const estimateCm = Number(heightCm.toPrecision(2));
        let unit = "centimeter";
        let amount = estimateCm;
        if (estimateCm < 1) {
            unit = "millimeter";
            amount = Number((estimateCm * 10).toPrecision(2));
        } else if (estimateCm >= 100) {
            unit = estimateCm >= 100000 ? "kilometer" : "meter";
            amount = Number((estimateCm / (estimateCm >= 100000 ? 100000 : 100)).toPrecision(2));
        }
        finalDescription += ` ${selfCharacterName} appears to be about ${amount} ${unit}${amount === 1 ? "" : "s"} tall`;

        const observerHeightCm = inPerspectiveCharacter.heightCm;
        if (characterId !== inPerspectiveOfCharacterId && Number.isFinite(observerHeightCm) && observerHeightCm > 0) {
            const comparison = describeRelativeMeasurement(heightCm / observerHeightCm, "height");
            finalDescription += `, ${comparison} ${inPerspectiveCharacterName}`;
        }
        finalDescription += ".";
    }

    finalDescription += " " + await getExternalDescriptionOfCharacterPostureOnly(deObject, characterId, inPerspectiveOfCharacterId, hideCurrentPosture);

    return {
        description: finalDescription,
        descriptionForUser: removeRanges(finalDescription, finalDescriptionForUserRanges),
    };
}

/**
 * @param {number} ratio Character measurement divided by the observer's measurement.
 * @param {"height" | "weight"} measurement
 */
function describeRelativeMeasurement(ratio, measurement) {
    const height = measurement === "height";
    if (ratio <= 0.01) return height ? "minuscule compared to" : "a minuscule fraction of the weight of";
    if (ratio <= 0.1) return height ? "tiny compared to" : "a tiny fraction of the weight of";
    if (ratio <= 0.5) return height ? "much shorter than" : "much lighter than";
    if (ratio < 0.75) return height ? "shorter than" : "lighter than";
    if (ratio < 0.9) return height ? "slightly shorter than" : "slightly lighter than";
    if (ratio <= 1.1) return `roughly the same ${measurement} as`;
    if (ratio <= 1.25) return height ? "slightly taller than" : "slightly heavier than";
    if (ratio < 2) return height ? "taller than" : "heavier than";
    if (ratio < 10) return height ? "much taller than" : "much heavier than";
    if (ratio < 100) return height ? "a giant compared to" : "many times as heavy as";
    return height ? "colossal compared to" : "at least a hundred times as heavy as";
}

/**
 * Removes the ranges by index, length, from the string. The ranges are expected to be sorted in ascending order and non-overlapping.
 * @param {string} str 
 * @param {Array<[number, number]>} ranges
 */
function removeRanges(str, ranges) {
    let result = "";
    let cursor = 0;
    for (const [index, length] of ranges) {
        result += str.slice(cursor, index);
        cursor = index + length;
    }
    return result + str.slice(cursor);
}

/**
 * @param {DEObject} deObject 
 * @param {string} characterId 
 * @param {string} inPerspectiveOfCharacterId
 * @param {boolean} hideCurrentPosture
 * @param {boolean} noName
 * @returns {Promise<string>}
 */
export async function getExternalDescriptionOfCharacterPostureOnly(deObject, characterId, inPerspectiveOfCharacterId, hideCurrentPosture = false, noName = false) {
    const character = deObject.characters[characterId];
    if (!character) {
        throw new Error(`Character ${characterId} not found.`);
    }
    const characterState = deObject.stateFor[characterId];
    if (!characterState) {
        throw new Error(`Character state for ${characterId} not found.`);
    }

    const posturesThatDoNotSpecifyGround = [
        "standing",
        "flying",
        "swimming",
    ]

    const characterExactLocation = await getCharacterExactLocation(deObject, character);

    if (!characterExactLocation.location) return "";
    const slotValue = deObject.world.locations[characterExactLocation.location].slots[characterExactLocation.locationSlot];
    const formattedSlotName = deObject.utils.templates.formatLocationSlotName(slotValue, inPerspectiveOfCharacterId, { type: "definite" })

    let postureAppliedOnDescription = (posturesThatDoNotSpecifyGround.includes(characterState.posture)) ? "at " + formattedSlotName : "on the ground at " + formattedSlotName;
    if (characterExactLocation.itemPathEnd && characterExactLocation.itemPath) {
        postureAppliedOnDescription = await locationPathToMessage(
            deObject,
            characterId,
            inPerspectiveOfCharacterId,
            characterExactLocation.location,
            [...characterExactLocation.itemPath, characterExactLocation.itemPathEnd]
        );
    }

    const inPerspectiveOfCharacterName = deObject.utils.templates.formatCharacterName(character, inPerspectiveOfCharacterId, {
        capitalize: true,
        type: "definite",
    });

    let messageFinal = "";
    if (!hideCurrentPosture) {
        messageFinal = postureToText(characterState.posture) + " " + postureAppliedOnDescription + ".";
    } else {
        messageFinal = postureAppliedOnDescription + ".";
    }
    if (!noName) {
        messageFinal = inPerspectiveOfCharacterName + " is " + messageFinal;
    }

    if (characterExactLocation.relativePosition) {
        // capitalize the first letter of the relative position
        messageFinal += " " + characterExactLocation.relativePosition.charAt(0).toUpperCase() + characterExactLocation.relativePosition.slice(1) + ".";
    }

    return messageFinal;
}

/**
 * @param {DEObject} deObject 
 * @param {string} characterId 
 * @param {string} inPerspectiveOfCharacterId 
 */
export async function getExternalDescriptionOfCharacterPostureOnlyChanged(deObject, characterId, inPerspectiveOfCharacterId) {
    const character = deObject.characters[characterId];
    if (!character) {
        throw new Error(`Character ${characterId} not found.`);
    }
    const characterState = deObject.stateFor[characterId];
    if (!characterState) {
        throw new Error(`Character state for ${characterId} not found.`);
    }

    const posturesThatDoNotSpecifyGround = [
        "standing",
        "flying",
        "swimming",
    ]

    const characterExactLocation = await getCharacterExactLocation(deObject, character);

    if (!characterExactLocation.location) return "";
    const slotValue = deObject.world.locations[characterExactLocation.location].slots[characterExactLocation.locationSlot];
    const formattedSlotName = deObject.utils.templates.formatLocationSlotName(slotValue, inPerspectiveOfCharacterId, { type: "definite" })

    let postureAppliedOnDescription = (posturesThatDoNotSpecifyGround.includes(characterState.posture)) ? "at " + formattedSlotName : "on the ground at " + formattedSlotName;
    if (characterExactLocation.itemPathEnd && characterExactLocation.itemPath) {
        postureAppliedOnDescription = await locationPathToMessage(
            deObject,
            characterId,
            inPerspectiveOfCharacterId,
            characterExactLocation.location,
            [...characterExactLocation.itemPath, characterExactLocation.itemPathEnd]
        );
    }

    const inPerspectiveOfCharacterName = deObject.utils.templates.formatCharacterName(character, inPerspectiveOfCharacterId, {
        capitalize: true,
        type: "definite",
    });

    let messageFinal = inPerspectiveOfCharacterName + " is now " + postureToText(characterState.posture) + " " + postureAppliedOnDescription + ".";

    if (characterExactLocation.relativePosition) {
        // capitalize the first letter of the relative position
        messageFinal += " " + characterExactLocation.relativePosition.charAt(0).toUpperCase() + characterExactLocation.relativePosition.slice(1) + ".";
    }

    return messageFinal;
}

/**
 * 
 * @param {DEPosture} posture 
 */
export function postureToText(posture) {
    switch (posture) {
        case "lying_down":
            return "lying down";
        case "lying_down+belly_down":
            return "lying down on the belly";
        case "lying_down+belly_up":
            return "lying down on the back";
        case "on_all_fours":
            return "on all fours";
        case "lying_down+sideways":
            return "lying down on the side";
        case "swimming+breaststroke":
            return "swimming in a breaststroke";
        case "swimming+backstroke":
            return "swimming in a backstroke";
        case "swimming+freestyle":
            return "swimming in a freestyle";
        case "swimming+floating":
            return "floating";
        case "swimming+butterfly":
            return "swimming in a butterfly stroke";
        case "lying_down+fetal_position":
            return "lying down in a fetal position";
        case "lying_down+sprawled_out":
            return "lying down sprawled out";
        case "lying_down+curled_up":
            return "lying down curled up";
        case "lying_down+fighting_stance":
            return "lying down in a fighting stance";
        case "standing+fighting_stance":
            return "standing in a fighting stance";
        default:
            return posture;
    }
}

/**
 * @type {DEPosture[]}
 */
const allPostures = [
    "standing",
    "standing+fighting_stance",
    "crawling",
    "climbing",
    "sitting",
    "lying_down",
    "lying_down+belly_up",
    "lying_down+belly_down",
    "lying_down+sideways",
    "lying_down+fetal_position",
    "lying_down+sprawled_out",
    "lying_down+curled_up",
    "lying_down+fighting_stance",
    "on_all_fours",
    "crouching",
    "kneeling",
    "hanging",
    "flying",
    "swimming",
    "swimming+breaststroke",
    "swimming+backstroke",
    "swimming+freestyle",
    "swimming+floating",
    "swimming+butterfly",
    "diving",
    "sinking",
    "squatting",
]

export function getBasicPostures() {
    return allPostures.filter(posture => !posture.includes("+"));
}

/**
 * @param {DEPosture} posture 
 */
export function getExtendedPosturesOf(posture) {
    return allPostures.filter(p => p.startsWith(posture + "+"));
}

/**
 * @type {Record<string, string>}
 */
export const POSTURE_MAP = {};
/**
 * @type {Record<string, string>}
 */
export const REVERSE_POSTURE_MAP = {};
for (const posture of allPostures) {
    // @ts-ignore
    POSTURE_MAP[posture] = postureToText(posture);
    // @ts-ignore
    REVERSE_POSTURE_MAP[postureToText(posture).toLowerCase().replace(/\s+/g, "_")] = posture;
}

/**
 * @param {string} humanReadable 
 */
export function humanReadablePostureToPosture(humanReadable) {
    const normalized = humanReadable.toLowerCase().replace(/\s+/g, "_");
    return REVERSE_POSTURE_MAP[normalized] || null;
}

/**
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} observer
 * @param {DEPerspectiveCharacter[]} characters
 * @param {DEPerspectiveCharacterMemory[]} memories
 * @returns {Promise<DEInternalDescriptionOfCharacter["relevantRelationshipsSummary"]>}
 */
async function summarizeRelationships(DE, observer, characters, memories) {
    const visible = characters.filter(character => character.perceptionForm !== "invisible");
    const visibleIds = new Set(visible.map(character => character.characterId));
    const bondsSystem = observer.bondSystem;
    
    const relevantMemories = [];
    for (const memory of memories) {
        if (!visibleIds.has(memory.characterId) && memory.relationship && await bondsSystem.takesNotice(
            DE.utils.bonds.getBondTowards(observer, memory.characterId).bondValue,
            observer,
            DE.characters[memory.characterId],
        )) relevantMemories.push(memory);
    }

    const ranked = [...visible, ...relevantMemories]
        .filter(entry => entry.characterId !== observer.id && entry.relationship.overview)
        .map(entry => {
            return { entry, strength: entry.relationship.rank };
        })
        .sort((a, b) => b.strength - a.strength);
    const parsed = await Promise.all(ranked.map(async ({ entry }) => ({
        entry,
        fragments: await parseNarration(DE, entry.relationship.overview.info, observer),
    })));

    /** @type {Array<{ ids: string[], titles: Set<string>, fragments: DEConversationMessageNarrationFragment[], tagIds: Set<string>[] }>} */
    const groups = [];
    // Equal display text can still have different tag boundaries.
    /** @type {Map<string, typeof groups>} */
    const byText = new Map();
    for (const { entry, fragments } of parsed) {
        const text = fragments.map(fragment => typeof fragment === "string" ? fragment : fragment.text).join("");
        const candidates = byText.get(text) ?? [];
        const group = candidates.find(candidate => isEquivalentNarration(candidate.fragments, fragments));
        if (!group) {
            const newGroup = {
                ids: [entry.characterId],
                titles: new Set([entry.relationship.title]),
                fragments,
                tagIds: fragments.map(fragment => new Set(typeof fragment === "string" ? [] : fragment.identifiers)),
            };
            groups.push(newGroup);
            candidates.push(newGroup);
            byText.set(text, candidates);
            continue;
        }
        group.ids.push(entry.characterId);
        group.titles.add(entry.relationship.title);
        fragments.forEach((fragment, index) => {
            if (typeof fragment !== "string") {
                for (const id of fragment.identifiers) group.tagIds[index].add(id);
            }
        });
    }
    return groups.map(({ ids, titles, fragments, tagIds }) => ({
        ids,
        title: [...titles].join(", "),
        summary: fragments.map((fragment, index) => typeof fragment === "string" ? fragment
            : `<${[...tagIds[index]].join(",")}:${fragment.text}>`).join(""),
    }));
}

/**
 * @param {DEObject} deObject 
 * @param {string} characterId
 * @param {DEPerspectiveCharacter[]} perspectiveCharacters
 * @param {DEPerspectiveCharacterMemory[]} rememberedCharacters
 * @return {Promise<DEInternalDescriptionOfCharacter>}
 */
export async function getInternalDescriptionOfCharacter(deObject, characterId, perspectiveCharacters, rememberedCharacters) {
    if (!deObject) {
        throw new Error("DEngine not initialized");
    }

    const character = deObject.characters[characterId];
    if (!character) {
        throw new Error(`Character ${characterId} not found.`);
    }

    const characterState = deObject.stateFor[characterId];
    if (!characterState) {
        throw new Error(`Character state for ${characterId} not found.`);
    }

    const selfName = deObject.utils.templates.formatCharacterName(character, character, { type: "definite", capitalize: true });

    /**
     * @type {DEInternalDescriptionOfCharacter}
     */
    const finalResult = {
        general: "",
        bio: "",
        actions: [],
        activeStates: [],
        dislikes: [],
        likes: [],
        relevantRelationshipsSummary: [],
        stateDominance: 0,
    }

    const lastBio = await deObject.database.searchIndividualMemory(characterId, {
        limit: 1,
        offset: 0,
        type: "biography",
        lastLearned: true,
    });

    if (!lastBio || lastBio.results.length === 0 || !(lastBio.results[0].content.trim())) {
        const startExistingTime = deObject.initialTime.time;
        const currentTime = deObject.currentTime.time;
        const timeSinceStartExisting = currentTime - startExistingTime;
        if (timeSinceStartExisting <= 10n) {
            finalResult.bio = `${selfName} existance just began, before there was nothing but the void; suddenly, ${selfName} came into being.`;
        } else {
            const characterExactLocation = await deObject.database.getCharacterLocationAndLocationSlot(character.id);
            const locationClockSystem = deObject.world.locations[characterExactLocation.location || ""].clockSystem || deObject.world.clockSystem;
            const timeAgo = locationClockSystem?.formatAgo(timeSinceStartExisting) || `${timeSinceStartExisting} seconds`;
            finalResult.bio = `${selfName} existance began ${timeAgo}, before there was nothing but the void; then, ${selfName} came into being.`;
        }
    } else {
        finalResult.bio = lastBio.results[0].content;
    }

    finalResult.general = typeof character.general === "string" ? character.general : await character.general({
        char: character,
    });

    for (const injectable of Object.values(character.generalCharacterDescriptionInjection)) {
        const injectableV = typeof injectable === "string" ? injectable : await injectable({
            char: character,
        });
        if (injectableV) {
            if (!finalResult.general.endsWith("\n\n")) {
                finalResult.general += "\n\n";
            }
            finalResult.general += injectableV;
        }
    }

    for (const state of characterState.states) {
        const stateInfo = character.stateDefinitions[state.state];
        let dominanceOfThisState = stateInfo.dominance;
        if (state.relieving && typeof stateInfo.dominanceAfterRelief === "number") {
            dominanceOfThisState = stateInfo.dominanceAfterRelief;
        }
        if (dominanceOfThisState > finalResult.stateDominance) {
            finalResult.stateDominance = dominanceOfThisState;
        }
    }

    for (const injectable of character.actionPromptInjection) {
        finalResult.actions.push(injectable);
    }
    for (const state of characterState.states) {
        const stateInfo = character.stateDefinitions[state.state];

        /**
         * @type {DEInternalDescriptionOfCharacterActiveState}
         */
        const activeStateToAdd = {
            actions: null,
            applyingState: state,
            stateInfo,
            calculatedDominance: state.relieving && typeof stateInfo.dominanceAfterRelief === "number" ? stateInfo.dominanceAfterRelief : stateInfo.dominance,
            expressive: null,
            injection: null,
        };

        if (activeStateToAdd.calculatedDominance >= finalResult.stateDominance || stateInfo.ignoreDominanceForActionPromptInjectionAndAlwaysInject) {
            const origin = state.relieving ? stateInfo.relievingActionPromptInjection : stateInfo.actionPromptInjection;
            if (origin) {
                activeStateToAdd.actions = [];
                for (const actionPromptInjectable of origin) {
                    activeStateToAdd.actions.push(actionPromptInjectable);
                }
            }
        }

        if (activeStateToAdd.calculatedDominance >= finalResult.stateDominance || stateInfo.ignoreDominanceForStateInjectionAndAlwaysInject) {
            let stateDescriptionForInjection = "";
            if (!state.relieving) {
                if (stateInfo.behaviourType === "INTENSITY_EXPRESSIVE") {
                    const roundedLevel = Math.round(state.intensity);
                    if (roundedLevel === 0) {
                        stateDescriptionForInjection = `${selfName} is currently slightly ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Slightly ${state.state}`;
                    } else if (roundedLevel === 1) {
                        stateDescriptionForInjection = `${selfName} is currently ${state.state}\n\n`;
                        activeStateToAdd.expressive = `${state.state}`;
                    } else if (roundedLevel === 2) {
                        stateDescriptionForInjection = `${selfName} is currently very ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Very ${state.state}`;
                    } else if (roundedLevel === 3) {
                        stateDescriptionForInjection = `${selfName} is currently extremely ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Extremely ${state.state}`;
                    } else if (roundedLevel === 4) {
                        stateDescriptionForInjection = `${selfName} is currently overwhelmingly ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Overwhelmingly ${state.state}`;
                    } else {
                        stateDescriptionForInjection = `${selfName} is currently ${state.state}\n\n`;
                        activeStateToAdd.expressive = `${state.state}`;
                    }
                } else if (stateInfo.behaviourType === "BINARY") {
                    stateDescriptionForInjection = `${selfName} is currently ${state.state}\n\n`;
                    activeStateToAdd.expressive = `${state.state}`;
                }
            } else {
                if (stateInfo.behaviourType === "INTENSITY_EXPRESSIVE") {
                    const roundedLevel = Math.round(state.intensity);
                    if (roundedLevel === 0) {
                        stateDescriptionForInjection = `${selfName} is currently relieving from being ${state.state}, nonetheless still slightly ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Relieving from being ${state.state}, nonetheless still Slightly ${state.state}`;
                    } else if (roundedLevel === 1) {
                        stateDescriptionForInjection = `${selfName} is currently relieving from being ${state.state}, nonetheless still ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Relieving from being ${state.state}, nonetheless still ${state.state}`;
                    } else if (roundedLevel === 2) {
                        stateDescriptionForInjection = `${selfName} is currently relieving from being ${state.state}, nonetheless still very ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Relieving from being ${state.state}, nonetheless still Very ${state.state}`;
                    } else if (roundedLevel === 3) {
                        stateDescriptionForInjection = `${selfName} is currently relieving from being ${state.state}, nonetheless still extremely ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Relieving from being ${state.state}, nonetheless still Extremely ${state.state}`;
                    } else if (roundedLevel === 4) {
                        stateDescriptionForInjection = `${selfName} is currently relieving from being ${state.state}, nonetheless still overwhelmingly ${state.state}\n\n`;
                        activeStateToAdd.expressive = `Relieving from being ${state.state}, nonetheless still Overwhelmingly ${state.state}`;
                    }
                } else if (stateInfo.behaviourType === "BINARY") {
                    stateDescriptionForInjection = `${selfName} is currently relieving from being ${state.state}, nonetheless still ${state.state}\n\n`;
                    activeStateToAdd.expressive = `Relieving from being ${state.state}, nonetheless still ${state.state}`;
                }
            }

            const generalDescriptionOrigin = !state.relieving ? stateInfo.general : stateInfo.generalAfterRelief;
            if (generalDescriptionOrigin) {
                const generalDescription = typeof generalDescriptionOrigin === "string" ? generalDescriptionOrigin : await generalDescriptionOrigin({
                    char: character,
                    causes: state.causes,
                });
                const trimmed = generalDescription.trim();
                if (trimmed) {
                    stateDescriptionForInjection += trimmed;
                }
            }

            stateDescriptionForInjection = stateDescriptionForInjection.trimEnd()

            if (stateDescriptionForInjection) {
                activeStateToAdd.injection = stateDescriptionForInjection;
            }
        }

        if (activeStateToAdd.calculatedDominance >= finalResult.stateDominance || stateInfo.ignoreDominanceForGeneralCharacterDescriptionAndAlwaysInject) {
            if (!state.relieving) {
                if (stateInfo.relievingGeneralCharacterDescriptionInjection) {
                    const relievingInjection = typeof stateInfo.relievingGeneralCharacterDescriptionInjection === "string" ? stateInfo.relievingGeneralCharacterDescriptionInjection : (await stateInfo.relievingGeneralCharacterDescriptionInjection({
                        char: character,
                        causes: state.causes,
                    })).trim();
                    if (relievingInjection) {
                        if (!finalResult.general.endsWith("\n\n")) {
                            finalResult.general += "\n\n";
                        }
                        finalResult.general += relievingInjection;
                    }
                }
            } else {
                if (stateInfo.generalCharacterDescriptionInjection) {
                    const injection = typeof stateInfo.generalCharacterDescriptionInjection === "string" ? stateInfo.generalCharacterDescriptionInjection : (await stateInfo.generalCharacterDescriptionInjection({
                        char: character,
                        causes: state.causes,
                    })).trim();
                    if (injection) {
                        if (!finalResult.general.endsWith("\n\n")) {
                            finalResult.general += "\n\n";
                        }
                        finalResult.general += injection;
                    }
                }
            }
        }

        if (activeStateToAdd.actions) {
            const causes = state.causes;
            /**
             * Bind this state's current causes while keeping cycle-dependent templates deferred.
             * @param {DEStringTemplateCharAndCausesForAction | undefined} template
             * @returns {DEStringTemplateCharOnlyForAction | undefined}
             */
            const bindCauses = (template) => {
                if (typeof template !== "function") {
                    return template;
                }
                return (info) => template({ ...info, causes });
            };

            for (const action of activeStateToAdd.actions) {
                finalResult.actions.push({
                    ...action,
                    action: bindCauses(action.action),
                    narrativeAction: bindCauses(action.narrativeAction),
                    narrativeEffect: bindCauses(action.narrativeEffect),
                });
            }
        }
    }

    if (!perspectiveCharacters && !rememberedCharacters) {
        const perspective = await deObject.utils.characterInfo.getPerspective(character);
        perspectiveCharacters = perspective.perspectiveCharacters;
        rememberedCharacters = perspective.rememberedCharacters;
    }
    finalResult.relevantRelationshipsSummary = await summarizeRelationships(
        deObject, character, perspectiveCharacters, rememberedCharacters,
    );

    for (const like of character.likes) {
        const globalInterest = deObject.interests[like];
        if (globalInterest) {
            finalResult.likes.push(globalInterest.simple);
        } else {
            finalResult.likes.push(like);
        }
    }
    for (const dislike of character.dislikes) {
        const globalInterest = deObject.interests[dislike];
        if (globalInterest) {
            finalResult.dislikes.push(globalInterest.simple);
        } else {
            finalResult.dislikes.push(dislike);
        }
    }

    return finalResult;
}

/**
 * @param {DEObject} deObject 
 * @param {DECompleteCharacterReference} character 
 * @returns 
 */
export async function whatIsWeatherLikeForCharacter(deObject, character) {
    if (!deObject) {
        throw new Error("DEngine not initialized");
    }
    if (!deObject.stateFor[character.id]) {
        throw new Error(`No state found for character "${character.id}".`);
    }
    const { location: characterLocationId, locationSlot: characterLocationSlotId } = await deObject.database.getCharacterLocationAndLocationSlot(character.id);
    if (!characterLocationId) return "";
    const location = deObject.world.locations[characterLocationId];
    const weatherThere = location.internalState.currentWeather;
    const weatherSystem = getWeatherSystemForLocationAndWeather(deObject, characterLocationId, weatherThere);

    if (!weatherSystem) {
        console.error(`Weather system "${weatherThere}" not found in location "${characterLocationId}".`);
        return `The current weather where "${character.id}" is (${characterLocationId}, ${characterLocationSlotId}) is "${weatherThere}".`;
    }

    const isSheltered = await isCharacterShelteredFromWeather(deObject, character, weatherThere, characterLocationId, characterLocationSlotId);

    const formattedCharacterName = deObject.utils.templates.formatCharacterName(character, character, { type: "definite" });
    const formattedLocationName = deObject.utils.templates.formatLocationName(characterLocationId, character, { type: "default" });
    const formattedLocationSlotName = deObject.utils.templates.formatLocationSlotName(location.slots[characterLocationSlotId], character, { type: "definite" });

    if (isSheltered.fullySheltered) {
        const noEffectDescription = typeof weatherSystem.noEffectDescription === "string" ? weatherSystem.noEffectDescription : await weatherSystem.noEffectDescription({ char: character });
        return `The current weather where ${formattedCharacterName} is (${formattedLocationName}, ${formattedLocationSlotName}) is "${weatherThere}". However, ${formattedCharacterName} is fully sheltered from its effects. ${isSheltered.reason || ""}, therefore ${noEffectDescription || "no weather effects apply to them."}`;
    } else if (isSheltered.partiallySheltered) {
        const partialEffectDescription = typeof weatherSystem.partialEffectDescription === "string" ? weatherSystem.partialEffectDescription : await weatherSystem.partialEffectDescription({ char: character });
        return `The current weather where ${formattedCharacterName} is (${formattedLocationName}, ${formattedLocationSlotName}) is "${weatherThere}". ${formattedCharacterName} is partially sheltered from its effects. ${isSheltered.reason || ""}, therefore ${partialEffectDescription || "some weather effects may apply to them."}`;
    } else if (isSheltered.negativelyExposed) {
        const negativeEffectsDescription = typeof weatherSystem.negativelyExposedDescription === "string" ? weatherSystem.negativelyExposedDescription : await weatherSystem.negativelyExposedDescription({ char: character });
        return `The current weather where ${formattedCharacterName} is (${formattedLocationName}, ${formattedLocationSlotName}) is "${weatherThere}". ${formattedCharacterName} is negatively exposed to its effects. ${isSheltered.reason || ""}, therefore ${negativeEffectsDescription || "strongly negative weather effects apply to them."}`;
    } else {
        const effectDescription = typeof weatherSystem.fullEffectDescription === "string" ? weatherSystem.fullEffectDescription : await weatherSystem.fullEffectDescription({ char: character });
        return `The current weather where ${formattedCharacterName} is (${formattedLocationName}, ${formattedLocationSlotName}) is "${weatherThere}". ${isSheltered.reason || ""}, therefore ${effectDescription || "all weather effects apply to them."}`;
    }
}

/**
 * Determines if a character is fully or partially sheltered from a certain weather condition
 * by their current location or surroundings, or by an item they are carrying or wearing.
 * @param {DEObject} deObject 
 * @param {DECompleteCharacterReference} character 
 * @param {string} weatherName
 * @param {string} locationId
 * @param {string} slotName
 */
export async function isCharacterShelteredFromWeather(deObject, character, weatherName, locationId, slotName) {
    if (!deObject) {
        throw new Error("DEngine not initialized");
    }

    const selfRef = getNameIdentificationForOneCharacterTowardsAnother(deObject, character, character);
    const locationName = deObject.utils.templates.formatLocationName(locationId, character, { type: "default" });

    const returnInformation = {
        fullySheltered: false,
        partiallySheltered: false,
        negativelyExposed: false,
        reason: `${selfRef} is fully exposed to the weather condition "${weatherName}"`,
    }

    const weatherSystem = getWeatherSystemForLocationAndWeather(deObject, locationId, weatherName);

    const locationInfo = deObject.world.locations[locationId];
    if (!locationInfo) {
        throw new Error(`Location ${locationId} not found in world.`);
    }

    const slotInfo = locationInfo.slots[slotName];
    if (!slotInfo) {
        throw new Error(`Slot ${slotName} not found in location ${locationId}.`);
    }

    const characterState = deObject.stateFor[character.id];
    if (!characterState) {
        throw new Error(`Character state for ${character.id} not found.`);
    }

    /**
     * @type {DEItem[]}
     */
    const potentiallyProtectingItemsCharacterIsInsideOf = await getAllItemsCharacterIsInsideOf(deObject, character);

    const wearing = await deObject.database.getWearingItems(character.id);
    const carrying = await deObject.database.getCarryingItems(character.id);

    // FULLY PROTECTED CHECKS
    // check for location based sheltering
    if ((slotInfo.slotFullyBlocksWeather || locationInfo.locationFullyBlocksWeather).includes(weatherName)) {
        returnInformation.fullySheltered = true;
        returnInformation.reason = `The location "${locationName}" fully blocks the weather condition "${weatherName}" for ${selfRef}`;
        return returnInformation;
    }

    // check if an item the character is carrying or wearing provides full sheltering
    for (const item of wearing) {
        if (item.wearableProperties?.fullyProtectsFromWeathers?.includes(weatherName)) {
            returnInformation.fullySheltered = true;
            returnInformation.reason = `The item "${item.name}" worn by ${selfRef} fully protects from the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }
    for (const item of carrying) {
        if (item.carriableProperties?.fullyProtectsFromWeathers?.includes(weatherName)) {
            returnInformation.fullySheltered = true;
            returnInformation.reason = `The item <${item.id}:${item.name}> carried by ${selfRef} fully protects from the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    if (weatherSystem.fullyProtectedNaked) {
        returnInformation.fullySheltered = true;
        returnInformation.reason = `Because ${selfRef} is naked ${selfRef} is immune to the weather condition "${weatherName}"`;
        return returnInformation;
    }
    if (weatherSystem.fullyProtectingWornItems.length > 0) {
        for (const item of wearing) {
            if (weatherSystem.fullyProtectingWornItems.includes(item.name)) {
                returnInformation.fullySheltered = true;
                returnInformation.reason = `The item <${item.id}:${item.name}> worn by ${selfRef} fully protects from the weather condition "${weatherName}"`;
                return returnInformation;
            }
        }
    }
    if (weatherSystem.fullyProtectingCarriedItems.length > 0) {
        for (const item of carrying) {
            if (weatherSystem.fullyProtectingCarriedItems.includes(item.name)) {
                returnInformation.fullySheltered = true;
                returnInformation.reason = `The item <${item.id}:${item.name}> carried by ${selfRef} fully protects from the weather condition "${weatherName}"`;
                return returnInformation;
            }
        }
    }
    for (const potentialProtectingItem of potentiallyProtectingItemsCharacterIsInsideOf || []) {
        if (potentialProtectingItem.containerProperties?.fullyProtectsFromWeathers?.includes(weatherName)) {
            returnInformation.fullySheltered = true;
            returnInformation.reason = `The item <${potentialProtectingItem.id}:${potentialProtectingItem.name}> that ${selfRef} is inside of fully protects from the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    if (weatherSystem.fullyProtectingStates.length > 0) {
        for (const state of characterState.states) {
            if (weatherSystem.fullyProtectingStates.includes(state.state)) {
                returnInformation.fullySheltered = true;
                // TODO improve this description of the state
                returnInformation.reason = `Because "${selfRef}" is "${state.state}", ${selfRef} is immune to the weather condition "${weatherName}"`;
                return returnInformation;
            }
        }
    }
    if (weatherSystem.fullyProtectedTemplate) {
        const hasFullProtect = typeof weatherSystem.fullyProtectedTemplate === "string" ? weatherSystem.fullyProtectedTemplate : await weatherSystem.fullyProtectedTemplate({ char: character });
        if (hasFullProtect) {
            returnInformation.fullySheltered = true;
            returnInformation.reason = `Because ${hasFullProtect}, ${selfRef} is immune to the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    // PARTIALLY PROTECTED CHECKS
    // check for location based sheltering
    if ((slotInfo.slotPartiallyBlocksWeather || locationInfo.locationPartiallyBlocksWeather).includes(weatherName)) {
        returnInformation.partiallySheltered = true;
        returnInformation.reason = `The location "${locationName}" partially blocks the weather condition "${weatherName}"`;
        return returnInformation;
    }

    //check if an item the character is carrying or wearing provides partial sheltering
    for (const item of wearing) {
        if (item.wearableProperties?.partiallyProtectsFromWeathers?.includes(weatherName)) {
            returnInformation.partiallySheltered = true;
            returnInformation.reason = `The item <${item.id}:${item.name}> worn by ${selfRef} partially protects from the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }
    for (const item of carrying) {
        if (item.carriableProperties?.partiallyProtectsFromWeathers?.includes(weatherName)) {
            returnInformation.partiallySheltered = true;
            returnInformation.reason = `The item <${item.id}:${item.name}> carried by ${selfRef} partially protects from the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }
    if (weatherSystem.partiallyProtectedNaked) {
        const isNaked = wearing.filter(item => item.wearableProperties?.coversTopNakedness || item.wearableProperties?.coversBottomNakedness).length === 0;
        if (isNaked) {
            returnInformation.partiallySheltered = true;
            returnInformation.reason = `Because ${selfRef} is partially/totally naked, ${selfRef} is partially immune to the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    if (weatherSystem.partiallyProtectingWornItems.length > 0) {
        for (const item of wearing) {
            if (weatherSystem.partiallyProtectingWornItems.includes(item.name)) {
                returnInformation.partiallySheltered = true;
                returnInformation.reason = `The item <${item.id}:${item.name}> worn by ${selfRef} partially protects from the weather condition "${weatherName}"`;
                return returnInformation;
            }
        }
    }

    if (weatherSystem.partiallyProtectingCarriedItems.length > 0) {
        for (const item of carrying) {
            if (weatherSystem.partiallyProtectingCarriedItems.includes(item.name)) {
                returnInformation.partiallySheltered = true;
                returnInformation.reason = `The item <${item.id}:${item.name}> carried by ${selfRef} partially protects from the weather condition "${weatherName}"`;
                return returnInformation;
            }
        }
    }

    for (const potentialProtectingItem of potentiallyProtectingItemsCharacterIsInsideOf || []) {
        if (potentialProtectingItem.containerProperties?.partiallyProtectsFromWeathers?.includes(weatherName)) {
            returnInformation.partiallySheltered = true;
            returnInformation.reason = `The item <${potentialProtectingItem.id}:${potentialProtectingItem.name}> that ${selfRef} is inside of partially protects from the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    if (weatherSystem.partiallyProtectingStates.length > 0) {
        for (const state of characterState.states) {
            if (weatherSystem.partiallyProtectingStates.includes(state.state)) {
                returnInformation.partiallySheltered = true;
                // TODO improve this description of the state
                returnInformation.reason = `Because ${selfRef} is in a state of "${state.state}", ${selfRef} is partially protected from the weather condition "${weatherName}".`;
                return returnInformation;
            }
        }
    }

    if (weatherSystem.partiallyProtectedTemplate) {
        const hasPartialEffect = typeof weatherSystem.partiallyProtectedTemplate === "string" ? weatherSystem.partiallyProtectedTemplate : await weatherSystem.partiallyProtectedTemplate(deObject, { char: character });
        if (hasPartialEffect) {
            returnInformation.partiallySheltered = true;
            returnInformation.reason = `Because ${hasPartialEffect}, ${selfRef} is partially protected from the weather condition "${weatherName}".`;
            return returnInformation;
        }
    }

    // NEGATIVELY EXPOSED CHECKS
    // check for location based negative exposure
    if ((slotInfo.slotNegativelyExposesCharactersToWeather || locationInfo.locationNegativelyExposesCharactersToWeather).includes(weatherName)) {
        returnInformation.negativelyExposed = true;
        returnInformation.reason = `The location "${locationName}" negatively exposes ${selfRef} to the weather condition "${weatherName}".`;
        return returnInformation;
    }

    // check if an item the character is carrying or wearing provides negative exposure
    for (const item of wearing) {
        if (item.wearableProperties?.negativelyExposesToWeathers?.includes(weatherName)) {
            returnInformation.negativelyExposed = true;
            returnInformation.reason = `The item "<${item.id}:${item.name}>" worn by ${selfRef} negatively exposes to the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    for (const item of carrying) {
        if (item.carriableProperties?.negativelyExposesToWeathers?.includes(weatherName)) {
            returnInformation.negativelyExposed = true;
            returnInformation.reason = `The item "<${item.id}:${item.name}>" carried by ${selfRef} negatively exposes to the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    if (weatherSystem.negativelyAffectedNaked) {
        const isNaked = wearing.filter(item => item.wearableProperties?.coversTopNakedness || item.wearableProperties?.coversBottomNakedness).length === 0;
        if (isNaked) {
            returnInformation.negativelyExposed = true;
            returnInformation.reason = `Because ${selfRef} is partially/totally naked, ${selfRef} is negatively exposed to the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    if (weatherSystem.negativelyAffectingWornItems.length > 0) {
        for (const item of wearing) {
            if (weatherSystem.negativelyAffectingWornItems.includes(item.name)) {
                returnInformation.negativelyExposed = true;
                returnInformation.reason = `The item "<${item.id}:${item.name}>" worn by ${selfRef} negatively exposes to the weather condition "${weatherName}"`;
                return returnInformation;
            }
        }
    }

    if (weatherSystem.negativelyAffectingCarriedItems.length > 0) {
        for (const item of carrying) {
            if (weatherSystem.negativelyAffectingCarriedItems.includes(item.name)) {
                returnInformation.negativelyExposed = true;
                returnInformation.reason = `The item "<${item.id}:${item.name}>" carried by ${selfRef} negatively exposes to the weather condition "${weatherName}"`;
                return returnInformation;
            }
        }
    }

    for (const potentialProtectingItem of potentiallyProtectingItemsCharacterIsInsideOf || []) {
        if (potentialProtectingItem.containerProperties?.negativelyExposesToWeathers?.includes(weatherName)) {
            returnInformation.negativelyExposed = true;
            returnInformation.reason = `The item "<${potentialProtectingItem.id}:${potentialProtectingItem.name}>" that ${selfRef} is inside of negatively exposes ${selfRef} to the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    if (weatherSystem.negativelyAffectingStates.length > 0) {
        for (const state of characterState.states) {
            if (weatherSystem.negativelyAffectingStates.includes(state.state)) {
                returnInformation.negativelyExposed = true;
                // TODO improve this description of the state
                returnInformation.reason = `Because ${selfRef} is in a state of "${state.state}", ${selfRef} is negatively exposed to the weather condition "${weatherName}"`;
                return returnInformation;
            }
        }
    }

    if (weatherSystem.negativelyAffectedTemplate) {
        const hasNegativeEffect = typeof weatherSystem.negativelyAffectedTemplate === "string" ? weatherSystem.negativelyAffectedTemplate : await weatherSystem.negativelyAffectedTemplate(deObject, { char: character });
        if (hasNegativeEffect) {
            returnInformation.negativelyExposed = true;
            returnInformation.reason = `Because ${hasNegativeEffect}, ${selfRef} is negatively exposed to the weather condition "${weatherName}"`;
            return returnInformation;
        }
    }

    return returnInformation;
}

/**
 * 
 * @param {DECompleteCharacterReference} character 
 * @param {DECompleteCharacterReference} towards
 * @returns {DEFamilyRelation|null} The family relation of the character towards the other character, or null if there is no family relation.
 */
export function getObjectiveFamilyBondRelation(character, towards) {
    const familyTie = character.objectiveFamilyTies[towards.id];
    return familyTie?.relation || null;
}

/**
 * @param {DEObject} deObject 
 * @param {DECompleteCharacterReference} character 
 * @param {DECompleteCharacterReference} towards
 * @return {Promise<string|null>}
 */
export async function getRelationship(deObject, character, towards) {
    if (!deObject) {
        throw new Error("DEngine not initialized");
    }
    if (!character.bondSystem) {
        return null;
    }
    const activeBond = deObject?.bonds[character.id]?.list.find(bond => bond.towards === towards.id);
    if (!activeBond) {
        return null;
    }
    const nameByBondSystem = character.bondSystem.relationshipName ? character.bondSystem.relationshipName(activeBond.bondValue, character, towards) : null;

    if (!(activeBond.relationshipNameOverride || nameByBondSystem)) {
        return null;
    }

    let relationshipNameResult = nameByBondSystem;
    if (typeof activeBond.relationshipNameOverride === "string") {
        relationshipNameResult = activeBond.relationshipNameOverride;
    }

    return relationshipNameResult;
}
