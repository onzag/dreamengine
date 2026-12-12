import { IdentifierDetail } from './identifier-detail.js';
import { getItemTreeContext, loadCharacterItemGroups } from './item-tree-data.js';
import { createItemTree } from './item-node.js';
import { getCharacterPortrait, getPerspectiveIndex } from './perspective-data.js';

export class CharacterDialog extends IdentifierDetail {
    constructor() { super(); this.kind = 'Character'; this.layout = 'character'; }

    /** @param {DEPerspective} perspective */
    getDisplayData(perspective) {
        const id = this.getAttribute('identifier-id') || '';
        const character = getPerspectiveIndex(perspective).characters.get(id);
        if (!character) throw new Error('Character is not available in this perspective.');
        const context = getItemTreeContext(perspective);
        const content = createItemTree(loadCharacterItemGroups(id, context), context);
        return {
            name: character.nameComplex,
            description: character.externalDescriptionForUser,
            states: character.states,
            portrait: getCharacterPortrait(character),
            banner: character.metadata.banner || '',
            content,
        };
    }

    /** @param {DEPerspective} perspective */
    async getStorymasterSections(perspective) {
        const id = this.getAttribute('identifier-id') || '';
        const character = getPerspectiveIndex(perspective).characters.get(id);
        if (!character) return [];
        return [
            {
                title: 'Character in perspective (at the time) (User\'s perspective)',
                value: character,
            },
        ];
    }
}
customElements.define('app-game-character-dialog', CharacterDialog);
