import { emotionsGrouped } from '../../../../engine/util/emotions.js';
import { scriptAsset } from '../../source-paths.js';

/** Snapshot lookups shared by views, narration and identifier dialogs. */

/** Select from snapshot assets, preserving the message portrait's emotion fallback order.
 * @param {(Pick<DEPerspectiveCharacter, 'metadata' | 'script'> & {primaryEmotion?: DEEmotionNames | null}) | null | undefined} character
 * @param {DEEmotionNames | null} [emotion]
 * @param {string} [voiceName] Hallucination voice whose portraits belong to this character.
 * @returns {string}
 */
export function getCharacterPortrait(character, emotion = character?.primaryEmotion, voiceName) {
    const primaryEmotion = emotion || 'neutral';
    const relatedEmotions = Object.values(emotionsGrouped).find(group => group.includes(primaryEmotion)) || [];
    const assets = voiceName === undefined ? character?.metadata.assets : character?.metadata.hallucinationAssets?.[voiceName];
    const portrait = [primaryEmotion, ...relatedEmotions, 'neutral'].map(key => assets?.[key]).find(Boolean);
    if (portrait || voiceName !== undefined || !character?.script) return portrait || '';
    return scriptAsset(character.script);
}

/** @param {Node | null} node @returns {DEPerspective | null} */
export function getPerspectiveFor(node) {
    while (node) {
        if ('currentPerspective' in node) {
            return /** @type {{currentPerspective: DEPerspective | null}} */ (node).currentPerspective;
        }
        node = node.parentNode || (node instanceof ShadowRoot ? node.host : null);
    }
    return null;
}

/** @type {WeakMap<DEPerspective, ReturnType<typeof buildIndex>>} */
const indexes = new WeakMap();

/** @param {DEPerspective} perspective */
function buildIndex(perspective) {
    /** @type {Map<string, DEPerspectiveCharacter>} */
    const characters = new Map();
    /** @type {Map<string, DEItemInPerspective>} */
    const items = new Map();
    const slots = new Map(perspective.ownLocation.slots.map(slot => [slot.slotId, slot]));
    /** @param {DEItemInPerspective[]} list */
    const addItems = list => {
        for (const item of list) {
            for (const { id } of item.ids) items.set(id, item);
            if (item.canSeeContents) addItems(item.containing);
            if (item.canSeeOntop) addItems(item.ontop);
        }
    };
    const visibleCharacters = [perspective.self,
        ...perspective.perspectiveCharacters.filter(character => character.perceptionForm !== 'invisible')];
    for (const character of visibleCharacters) {
        if (characters.has(character.characterId)) continue;
        characters.set(character.characterId, character);
        if (character.canTellDetailsOfClothingOrCarriedItems) {
            addItems(character.carryingItems);
            addItems(character.wearingItems);
        }
    }
    for (const slot of slots.values()) if (slot.canSeeItems) addItems(slot.items);
    return { characters, items, slots };
}

/** @param {DEPerspective} perspective */
export function getPerspectiveIndex(perspective) {
    let index = indexes.get(perspective);
    if (!index) {
        index = buildIndex(perspective);
        indexes.set(perspective, index);
    }
    return index;
}

/** Parse the perspective's already formatted narration with the engine parser.
 * @param {string} text
 * @returns {Promise<DEConversationMessageNarrationFragment[]>}
 */
export async function parsePerspectiveNarration(text) {
    if (!text.trim()) return [];
    return window.ENGINE_WORKER_CLIENT.queryDEObject({
        path: ['utils', 'narrationAndDialogue', 'parseNarration'], call: [text],
    });
}
