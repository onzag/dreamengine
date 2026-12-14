/**
 * Shuffles an array in place using the Fisher-Yates algorithm.
 * @template T
 * @param {T[]} arr
 * @returns {T[]}
 */
function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

/**
 * Builds a randomised BFS location visit order starting from `startLocationId`.
 *
 * Within each BFS depth level the locations are shuffled so the character does
 * not always take from the same neighbour first.  At shallow depths there is a
 * decreasing probability of swapping the current depth level with the next one,
 * so the character sometimes looks further away before checking the nearest
 * spot.  The probability is highest at depth 0 (the character's own location)
 * and reaches zero by depth 3, ensuring the character still strongly prefers
 * clothing that is actually nearby.
 *
 * @param {DEWorld} world
 * @param {string} startLocationId
 * @returns {string[]}
 */
function buildClothingSearchOrder(world, startLocationId) {
    /** @type {string[][]} */
    const byDepth = [[startLocationId]];
    const visited = new Set([startLocationId]);
    const queue = [{ locationId: startLocationId, depth: 0 }];

    while (queue.length > 0) {
        // @ts-ignore
        const { locationId, depth } = queue.shift();
        const location = world.locations[locationId];
        if (!location) continue;

        // Collect unique unvisited neighbours from every connection that touches this location.
        const nextIds = [];
        const seenNext = new Set();
        for (const conn of Object.values(world.connections)) {
            let nextId = null;
            if (conn.from === locationId && !visited.has(conn.to)) {
                nextId = conn.to;
            } else if (conn.bidirectional && conn.to === locationId && !visited.has(conn.from)) {
                nextId = conn.from;
            }
            if (nextId && !seenNext.has(nextId)) {
                seenNext.add(nextId);
                nextIds.push(nextId);
            }
        }

        // Randomise the order in which neighbours are queued so the character
        // does not always favour the same connection direction.
        shuffleArray(nextIds);
        for (const id of nextIds) {
            visited.add(id);
            if (!byDepth[depth + 1]) byDepth[depth + 1] = [];
            byDepth[depth + 1].push(id);
            queue.push({ locationId: id, depth: depth + 1 });
        }
    }

    // Build the final ordered list.  At each depth level we decide (with
    // decreasing probability) whether to put the *next* depth level before this
    // one, biasing the search towards connections before the current location at
    // shallow depths and towards the current location at deeper depths.
    //   depth 0 → ~75 % chance to check connections first
    //   depth 1 → ~45 % chance
    //   depth 2 → ~15 % chance
    //   depth 3+ → never swap
    const finalOrder = [];
    let d = 0;
    while (d < byDepth.length) {
        const currentLevel = shuffleArray([...byDepth[d]]);
        const swapProb = Math.max(0, 0.75 - d * 0.30);
        const doSwap = Math.random() < swapProb && d + 1 < byDepth.length;

        if (doSwap) {
            finalOrder.push(...shuffleArray([...byDepth[d + 1]]));
            finalOrder.push(...currentLevel);
            d += 2;
        } else {
            finalOrder.push(...currentLevel);
            d += 1;
        }
    }

    return finalOrder;
}

/**
 * Searches every location in `searchOrder` for an item that satisfies `matchFn`.
 * Items within each location are checked in a randomised order so different
 * calls return variety even when the same location is visited.
 *
 * @param {DEObject} DE
 * @param {string[]} searchOrder
 * @param {(item: DEItem) => boolean} matchFn
 * @returns {Promise<DEItem | null>}
 */
async function findClothingItem(DE, searchOrder, matchFn) {
    for (const locationId of searchOrder) {
        const location = DE.world.locations[locationId];
        if (!location) continue;

        const roots = [];
        for (const slot of Object.values(location.slots)) {
            roots.push(...await DE.database.getItemsDirectlyAtLocationSlot(locationId, slot.id));
        }
        const descendants = await DE.database.getItemDescendants(roots.map(item => item.id));
        const candidates = [...roots, ...descendants.map(entry => entry.item)].filter(matchFn);

        if (candidates.length > 0) {
            return candidates[Math.floor(Math.random() * candidates.length)];
        }
    }
    return null;
}

/**
 * @param {DEObject} DE
 * @param {DEItem} item 
 * @param {DECompleteCharacterReference} character
 * @param {"tight" | "loose" | "normal"} fitment
 */
export async function resizeClothingItem(DE, item, character, fitment) {
    const [clone] = await DE.utils.items.cloneItem(item, 1);
    adjustFit(clone, character, fitment);
    await DE.database.updateItem(clone.id, { wearableProperties: clone.wearableProperties });
    return clone;
}

/**
 * @param {DEItem} newItem
 * @param {DECompleteCharacterReference} character
 * @param {"tight" | "loose" | "normal"} fitment
 */
function adjustFit(newItem, character, fitment) {
    if (!newItem.wearableProperties) return;
    const idealWeightForItem = (newItem.wearableProperties.volumeRangeMaxLiters + newItem.wearableProperties.volumeRangeMinLiters) / 2;
    const step = (newItem.wearableProperties.volumeRangeMaxLiters - newItem.wearableProperties.volumeRangeMinLiters);
    const scaleFactor = character.weightKg / idealWeightForItem;
    if (fitment === "normal") {
        const alreadyFits = character.weightKg >= newItem.wearableProperties.volumeRangeMinLiters && character.weightKg <= newItem.wearableProperties.volumeRangeMaxLiters;
        if (alreadyFits) return;
        newItem.wearableProperties.volumeRangeMaxLiters *= scaleFactor;
        newItem.wearableProperties.volumeRangeMinLiters *= scaleFactor;
        newItem.wearableProperties.volumeRangeFlexibilityLeewaySnug *= scaleFactor;
        newItem.wearableProperties.volumeRangeFlexibilityLeewayLoose *= scaleFactor;
    } else if (fitment === "tight") {
        if (newItem.wearableProperties.volumeRangeFlexibilityLeewaySnug) {
            const actualMaxWeightForItem = newItem.wearableProperties.volumeRangeMinLiters;
            const actualMinWeightForItem = newItem.wearableProperties.volumeRangeMinLiters - newItem.wearableProperties.volumeRangeFlexibilityLeewaySnug;

            const alreadyFitsTightly = character.weightKg > actualMinWeightForItem && character.weightKg < actualMaxWeightForItem;
            if (alreadyFitsTightly) return;

            const idealTightWeightForItem = (actualMaxWeightForItem + actualMinWeightForItem) / 2;
            const tightScaleFactor = character.weightKg / idealTightWeightForItem;
            newItem.wearableProperties.volumeRangeMaxLiters *= tightScaleFactor;
            newItem.wearableProperties.volumeRangeMinLiters *= tightScaleFactor;
            newItem.wearableProperties.volumeRangeFlexibilityLeewaySnug *= tightScaleFactor;
            newItem.wearableProperties.volumeRangeFlexibilityLeewayLoose *= tightScaleFactor;
        } else {
            const tightWeightForItem = newItem.wearableProperties.volumeRangeMinLiters + (step * 0.9);
            const tightScaleFactor = character.weightKg / tightWeightForItem;
            newItem.wearableProperties.volumeRangeMaxLiters *= tightScaleFactor;
            newItem.wearableProperties.volumeRangeMinLiters *= tightScaleFactor;
            newItem.wearableProperties.volumeRangeFlexibilityLeewaySnug *= tightScaleFactor;
            newItem.wearableProperties.volumeRangeFlexibilityLeewayLoose *= tightScaleFactor;
        }
    } else if (fitment === "loose") {
        if (newItem.wearableProperties.volumeRangeFlexibilityLeewayLoose) {
            const actualMaxWeightForItem = newItem.wearableProperties.volumeRangeMaxLiters + newItem.wearableProperties.volumeRangeFlexibilityLeewayLoose;
            const actualMinWeightForItem = newItem.wearableProperties.volumeRangeMaxLiters;

            const alreadyFitsLoosely = character.weightKg > actualMinWeightForItem && character.weightKg < actualMaxWeightForItem;
            if (alreadyFitsLoosely) return;

            const idealLooseWeightForItem = (actualMaxWeightForItem + actualMinWeightForItem) / 2;
            const looseScaleFactor = character.weightKg / idealLooseWeightForItem;
            newItem.wearableProperties.volumeRangeMaxLiters *= looseScaleFactor;
            newItem.wearableProperties.volumeRangeMinLiters *= looseScaleFactor;
            newItem.wearableProperties.volumeRangeFlexibilityLeewaySnug *= looseScaleFactor;
            newItem.wearableProperties.volumeRangeFlexibilityLeewayLoose *= looseScaleFactor;
        } else {
            const looseWeightForItem = newItem.wearableProperties.volumeRangeMaxLiters - (step * 0.9);
            const looseScaleFactor = character.weightKg / looseWeightForItem;
            newItem.wearableProperties.volumeRangeMaxLiters *= looseScaleFactor;
            newItem.wearableProperties.volumeRangeMinLiters *= looseScaleFactor;
            newItem.wearableProperties.volumeRangeFlexibilityLeewaySnug *= looseScaleFactor;
            newItem.wearableProperties.volumeRangeFlexibilityLeewayLoose *= looseScaleFactor;
        }
    }
}

/**
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} character
 * @param {"tight" | "loose" | "normal"} fitment
 */
export async function giveCharacterRandomClothing(DE, character, fitment) {
    const wearing = await DE.database.getWearingItems(character.id);
    /** @param {DEItem} item */
    async function wear(item) {
        const clone = await resizeClothingItem(DE, item, character, fitment);
        await DE.database.moveItemToBeWornByCharacter(clone.id, character.id);
    }
    let isNotWearingBottomClothes = !wearing.some(item => item.wearableProperties?.coversBottomNakedness && !item.wearableProperties.underwear);
    let isNotWearingBottomUnderwear = !wearing.some(item => item.wearableProperties?.coversBottomNakedness && item.wearableProperties.underwear);
    let isNotWearingTopClothes = !wearing.some(item => item.wearableProperties?.coversTopNakedness && !item.wearableProperties.underwear);

    // we don't want to give a male or ambiguous character top underwear so it defaults to true for male
    let isNotWearingTopUnderwear = character.genderAppearance <= 0.75 ? false : !wearing.some(item => item.wearableProperties?.coversTopNakedness && item.wearableProperties.underwear);

    /**
     * Returns true when the item's preferred gender is compatible with this character.
     * Items marked "any" always match; characters with an ambiguous gender may wear
     * anything (male-coded, female-coded, or gender-neutral clothing).
     * @param {DEItem} item
     * @returns {boolean}
     */
    const isGenderCompatible = (item) => {
        const preferred = item.wearableProperties?.preferredGender;
        if (preferred === "any") return true;
        if (character.genderAppearance > 0.25 && character.genderAppearance < 0.75) return true;
        return preferred === "male" ? character.genderAppearance <= 0.25 : preferred === "female" ? character.genderAppearance >= 0.75 : true;
    };

    const { location } = await DE.database.getCharacterLocationAndLocationSlot(character.id);
    if (!location) return;
    const searchOrder = buildClothingSearchOrder(DE.world, location);

    if (isNotWearingBottomClothes) {
        let item = await findClothingItem(DE, searchOrder, (item) =>
            !!item.wearableProperties &&
            item.wearableProperties.coversBottomNakedness &&
            !item.wearableProperties.underwear &&
            !item.wearableProperties.noRandomClothingSpawn &&
            (fitment === "normal" ? true : (fitment === "tight" ? !!item.wearableProperties.volumeRangeFlexibilityLeewaySnug : !!item.wearableProperties.volumeRangeFlexibilityLeewayLoose)) &&
            isGenderCompatible(item)
        );
        if (!item && fitment !== "normal") {
            // If we didn't find a tight/loose bottom clothing item, try again without the fitment requirement.
            item = await findClothingItem(DE, searchOrder, (item) =>
                !!item.wearableProperties &&
                item.wearableProperties.coversBottomNakedness &&
                !item.wearableProperties.underwear &&
                !item.wearableProperties.noRandomClothingSpawn &&
                isGenderCompatible(item)
            );
        }
        if (item) {
            await wear(item);
            if (item.wearableProperties?.coversTopNakedness) {
                isNotWearingTopClothes = false;
            }
        }
    }

    if (isNotWearingBottomUnderwear) {
        const item = await findClothingItem(DE, searchOrder, (item) =>
            !!item.wearableProperties &&
            item.wearableProperties.coversBottomNakedness &&
            item.wearableProperties.underwear &&
            !item.wearableProperties.noRandomClothingSpawn &&
            isGenderCompatible(item)
        );
        if (item) {
            await wear(item);
            if (item.wearableProperties?.coversTopNakedness) {
                isNotWearingTopUnderwear = false;
            }
        }
    }

    if (isNotWearingTopClothes) {
        let item = await findClothingItem(DE, searchOrder, (item) =>
            !!item.wearableProperties &&
            item.wearableProperties.coversTopNakedness &&
            !item.wearableProperties.underwear &&
            !item.wearableProperties.noRandomClothingSpawn &&
            (fitment === "normal" ? true : (fitment === "tight" ? !!item.wearableProperties.volumeRangeFlexibilityLeewaySnug : !!item.wearableProperties.volumeRangeFlexibilityLeewayLoose)) &&
            isGenderCompatible(item)
        );
        if (!item && fitment !== "normal") {
            // If we didn't find a tight/loose top clothing item, try again without the fitment requirement.
            item = await findClothingItem(DE, searchOrder, (item) =>
                !!item.wearableProperties &&
                item.wearableProperties.coversTopNakedness &&
                !item.wearableProperties.underwear &&
                !item.wearableProperties.noRandomClothingSpawn &&
                isGenderCompatible(item)
            );
        }
        if (item) await wear(item);
    }

    // Top underwear (e.g. bras) is only relevant for non-male characters.
    // isNotWearingTopUnderwear is always true for males (see above), so the
    // extra gender guard here is what actually prevents males from receiving it.
    if (isNotWearingTopUnderwear) {
        const item = await findClothingItem(DE, searchOrder, (item) =>
            !!item.wearableProperties &&
            item.wearableProperties.coversTopNakedness &&
            item.wearableProperties.underwear &&
            !item.wearableProperties.noRandomClothingSpawn &&
            isGenderCompatible(item)
        );
        if (item) await wear(item);
    }
}