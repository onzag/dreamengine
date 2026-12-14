import { escapeHTML, formatName, renderCharacterDetails } from './character-details.js';

/** @typedef {import('./party.js').PartyMember & {exposedCount: number, disabledReason: string, metadata?: DEScriptExposeCharacter['metadata']}} CharacterOption */

/** @param {{namespace: string, id: string}} world @returns {Promise<CharacterOption[]>} */
export async function loadPlayCharacters(world) {
    const { exposedCharactersAlready, exposeCharacters } = await window.ENGINE_WORKER_CLIENT.jsEngineGetRealExposeCharacters({
        expectedToImport: [`${world.namespace}/${world.id}`],
    });
    return collectPlayCharacters(exposedCharactersAlready, exposeCharacters);
}

/** @typedef {ReturnType<import('../../../jsengine/index.js').DEJSEngine['getRealExposeCharacters']>['exposeCharacters']} CharacterScripts */
/** @param {CharacterScripts} exposedCharactersAlready @param {CharacterScripts} [exposeCharacters] @returns {CharacterOption[]} */
export function collectPlayCharacters(exposedCharactersAlready, exposeCharacters = []) {
    const scripts = [
        ...exposedCharactersAlready.map(script => ({ ...script, addedByWorld: true })),
        ...exposeCharacters.filter(script => script.type === 'characters').map(script => ({ ...script, addedByWorld: false })),
    ];
    /** @type {CharacterOption[]} */
    const characters = [];
    const seen = new Set();
    for (const script of scripts) {
        const exposed = Object.entries(script.exposeCharacters || {});
        const separator = script.scriptKey.indexOf('/');
        const namespace = script.scriptKey.slice(0, separator);
        const id = script.scriptKey.slice(separator + 1);
        const system = namespace.startsWith('@');
        const fallback = `${system ? '@' : ''}assets/${system ? namespace.slice(1) : namespace}/${id}/profile`;
        const language = script.language || 'en';
        const engineLanguage = window.DREAMENGINE_LANGUAGE || 'en';
        const disabledReason = script.metadata?.__placeholder ? 'Not ready — no content in the file.'
            : script.metadata?.__in_progress ? 'Not ready — still in progress.'
            : language !== '*' && language.split('-')[0] !== engineLanguage.split('-')[0]
                ? `Not compatible — script is in ${language}, engine is in ${engineLanguage}.` : '';
        for (const [name, definition] of exposed) {
            const scriptGivenId = definition?.scriptGivenId;
            if (typeof scriptGivenId !== 'string' || !scriptGivenId.trim() || seen.has(scriptGivenId)) continue;
            seen.add(scriptGivenId);
            characters.push({
                namespace, id, scriptGivenId, name, addedByWorld: script.addedByWorld,
                metadata: definition.metadata,
                asset: definition.asset || fallback, description: definition.description || '',
                details: definition.details || {}, exposedCount: exposed.length, disabledReason,
            });
        }
    }
    return characters.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * @param {import('./party.js').PartyMember & {disabledReason?: string}} character
 * @param {{party?: boolean, self?: boolean}} [options]
 */
export function renderCharacterCard(character, { party = false, self = false } = {}) {
    const reason = character.disabledReason || '';
    return `
        <button type="button" class="character-card${party ? ' party-card' : ''}${self ? ' self-insert' : ''}${reason ? ' disabled' : ''}"
            data-script-given-id="${escapeHTML(character.scriptGivenId)}" ${self ? 'data-self="true"' : ''}
            aria-pressed="false" ${reason ? 'disabled' : ''}>
            <span class="character-card-image"><app-asset-image image-url="${escapeHTML(character.asset)}" default-image="./images/default-profile.png"></app-asset-image></span>
            <span class="character-card-name">${formatName(escapeHTML(character.name))}</span>
            ${character.addedByWorld ? '<span class="character-card-desc">Added by the world</span>' : ''}
            ${(character.exposedCount || 0) > 1 ? '<span class="character-card-mcs">Multiple-character script</span>' : ''}
            ${character.description ? `<span class="character-card-desc">${escapeHTML(character.description)}</span>` : ''}
            ${renderCharacterDetails(character.details)}
            ${reason ? `<span class="character-card-disabled-note">${escapeHTML(reason)}</span>` : ''}
            ${party ? '<span class="party-selected-badge">✓ In party</span>' : ''}
        </button>`;
}
