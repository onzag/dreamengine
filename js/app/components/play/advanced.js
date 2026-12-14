import { collectPlayCharacters } from './character-card.js';
import '../world-image.js';

/** @typedef {{id: string | null, name: string, asset: string}} Player */
/** @typedef {'world' | 'user' | 'characters'} Location */
/** @typedef {DEScriptExposeProperties[string]} Property */
/** @typedef {{path: string, key: string, property: Property}} Field */
/** @typedef {string | number | boolean} Value */
/** @typedef {Player & {location: Location, metadata?: DEScriptExposeCharacter['metadata']}} Target */

/** @param {Property} property @param {Target} target */
function applies(property, target) {
    if (property.propertyLocation === 'world') return target.location === 'world';
    if (target.location === 'world' || (target.location === 'user' && property.affectOnlyCharactersDeniesUser)) return false;
    const ids = property.affectOnlyCharactersWithScriptGivenId;
    if (ids && (target.id === null || !ids.includes(target.id))) return false;
    const truthyKeys = property.affectOnlyCharactersRequiresExposeMetadataTruthyValue;
    const falsyKeys = property.affectOnlyCharactersRequiresExposeMetadataFalsyValue;
    const metadata = target.metadata;
    /** @param {string} key */
    const isTruthy = key => !!metadata && Object.prototype.hasOwnProperty.call(metadata, key) && Boolean(metadata[key]);
    return (!truthyKeys || truthyKeys.every(isTruthy)) && (!falsyKeys || !falsyKeys.some(isTruthy));
}

/** @param {Property} property @param {Value} value */
function accepts(property, value) {
    if (property.options && !property.options.some(option => option.value === value)) return false;
    if (property.type === 'boolean' || property.type === 'string') return typeof value === property.type;
    return typeof value === 'number' && Number.isFinite(value)
        && (!property.type.startsWith('integer') || Number.isInteger(value))
        && (!property.type.includes('positive') || value >= 0)
        && (!property.type.endsWith('nonzero') || value > 0);
}

/** @param {string} title @param {() => void} expand */
function disclosure(title, expand) {
    const box = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = title;
    box.append(summary);
    const onToggle = () => {
        if (!box.open) return;
        box.removeEventListener('toggle', onToggle);
        expand();
    };
    box.addEventListener('toggle', onToggle);
    return box;
}

export class PlayAdvancedStep extends HTMLElement {
    root = this.attachShadow({ mode: 'open' });
    /** @type {string[]} */
    imports = [];
    /** @type {Player} */
    player = { id: null, name: '', asset: 'profile' };
    /** @type {Map<string, Value>} */
    edits = new Map();
    ready = false;

    get valid() {
        return this.ready && !this.root.querySelector(':invalid');
    }

    async connectedCallback() {
        this.root.innerHTML = `
            <link rel="stylesheet" href="${new URL('./advanced.css', import.meta.url).href}">
            <h2>Advanced</h2>
            <p>Customize the starting properties for this game.</p>
            <div role="status">Loading properties…</div>
            <div class="scripts"></div>`;
        const status = /** @type {HTMLElement} */ (this.root.querySelector('[role=status]'));
        const request = { expectedToImport: this.imports };
        try {
            const [scripts, characters] = await Promise.all([
                window.ENGINE_WORKER_CLIENT.jsEngineGetRealExposeProperties(request),
                window.ENGINE_WORKER_CLIENT.jsEngineGetRealExposeCharacters(request),
            ]);
            if (!this.isConnected) return;
            const imported = collectPlayCharacters(characters.exposedCharactersAlready);
            const identity = imported.find(c => c.scriptGivenId === this.player.id);
            /** @type {Target[]} */
            const targets = [
                { location: 'world', id: null, name: 'World level properties', asset: '' },
                { location: 'user', ...this.player, name: `${this.player.name} (you)`, metadata: identity?.metadata },
                ...imported
                    .filter(c => c.scriptGivenId !== this.player.id)
                    .map(c => ({ location: /** @type {const} */ ('characters'), id: c.scriptGivenId, name: c.name, asset: c.asset, metadata: c.metadata })),
            ];
            const warnings = this.renderScripts(scripts, targets);
            status.textContent = [...warnings].join(' ');
            if (!this.root.querySelector('details')) status.textContent = 'No advanced properties apply to this game.';
            this.ready = true;
            this.dispatchEvent(new Event('advanced-change'));
        } catch (error) {
            if (!this.isConnected) return;
            console.error('Failed to load advanced properties:', error);
            status.textContent = 'Could not load advanced properties. ';
            const retry = document.createElement('button');
            retry.textContent = 'Try again';
            retry.onclick = () => this.connectedCallback();
            status.append(retry);
        }
    }

    /** @param {{scriptKey:string, exposeProperties:DEScriptExposeProperties}[]} scripts @param {Target[]} targets */
    renderScripts(scripts, targets) {
        const container = /** @type {HTMLElement} */ (this.root.querySelector('.scripts'));
        const warnings = new Set();
        const stale = new Set(this.edits.keys());
        /** @type {Map<string, {scriptKey: string, property: Property}[]>} */
        const owners = new Map();
        for (const { scriptKey, exposeProperties } of scripts) {
            /** @type {{key: string, property: Property, available: (target: Target) => boolean}[]} */
            const definitions = [];
            for (const [key, property] of Object.entries(exposeProperties)) {
                const previous = owners.get(key) || [];
                for (const other of previous) {
                    if (targets.some(t => applies(property, t) && applies(other.property, t))) {
                        warnings.add(`Both ${other.scriptKey} and ${scriptKey} define “${key}”. Shared targets use the first definition.`);
                    }
                }
                /** @param {Target} target */
                const available = target => applies(property, target) && !previous.some(other => applies(other.property, target));
                if (targets.some(available)) definitions.push({ key, property, available });
                owners.set(key, [...previous, { scriptKey, property }]);
            }
            if (!definitions.length) continue;
            const modifiedTargets = new Set();
            for (const path of stale) {
                const [source, location, id, key] = JSON.parse(path);
                if (source !== scriptKey) continue;
                const target = targets.find(t => t.location === location && t.id === id);
                const definition = definitions.find(d => d.key === key);
                const value = this.edits.get(path);
                if (target && definition?.available(target) && value !== undefined &&
                    value !== definition.property.displayDefault && accepts(definition.property, value)) {
                    modifiedTargets.add(target);
                    stale.delete(path);
                }
            }
            const script = disclosure(scriptKey, () => {
                for (const target of targets) {
                    if (!definitions.some(d => d.available(target))) continue;
                    const group = disclosure(target.name, () => {
                        for (const { key, property, available } of definitions) {
                            if (!available(target)) continue;
                            const path = JSON.stringify([scriptKey, target.location, target.id, key]);
                            group.append(this.createField({ path, key, property }));
                        }
                    });
                    if (target.asset) {
                        const portrait = document.createElement('app-asset-image');
                        portrait.setAttribute('image-url', target.asset);
                        portrait.setAttribute('default-image', 'images/default-profile.png');
                        portrait.setAttribute('aria-hidden', 'true');
                        group.querySelector('summary')?.prepend(portrait);
                    }
                    group.classList.toggle('edited', modifiedTargets.has(target));
                    script.append(group);
                }
            });
            script.classList.toggle('edited', modifiedTargets.size > 0);
            if (scriptKey.startsWith('@')) {
                const tag = document.createElement('small');
                tag.textContent = 'System';
                script.querySelector('summary')?.append(tag);
            }
            container.append(script);
        }
        for (const path of stale) this.edits.delete(path);
        return warnings;
    }

    /** @param {Field} field */
    createField({ path, key, property }) {
        const label = document.createElement('label');
        label.textContent = property.label || key;
        if (property.description?.trim()) {
            const description = document.createElement('span');
            description.textContent = property.description;
            label.append(description);
        }
        const displayDefault = property.displayDefault ?? (property.type === 'boolean' ? false : '');
        const initial = this.edits.get(path) ?? displayDefault;
        let control;
        /** @type {() => Value} */
        let read;
        if (property.options) {
            const select = document.createElement('select');
            const options = property.options;
            if (!options.some(option => option.value === displayDefault)) select.add(new Option(String(displayDefault), ''));
            for (const [index, option] of options.entries()) {
                const item = new Option(option.label, String(index));
                item.title = option.description || '';
                select.add(item);
                if (option.value === initial) select.value = String(index);
            }
            read = () => select.value === '' ? displayDefault : options[Number(select.value)].value;
            control = select;
        } else {
            const input = document.createElement('input');
            if (property.type === 'boolean') {
                input.type = 'checkbox';
                input.checked = initial === true;
                read = () => input.checked;
            } else if (property.type === 'string') {
                input.value = String(initial ?? '');
                read = () => input.value;
            } else {
                input.type = 'number';
                input.step = property.type.startsWith('integer') ? '1' : 'any';
                if (property.type.includes('positive')) input.min = property.type === 'integer-positive-nonzero' ? '1' : '0';
                input.value = String(initial ?? '');
                read = () => input.valueAsNumber;
            }
            control = input;
        }
        label.classList.toggle('edited', this.edits.has(path));
        const error = document.createElement('span');
        error.className = 'error';
        error.setAttribute('aria-live', 'polite');
        const warning = document.createElement('span');
        warning.className = 'property-warning';
        warning.setAttribute('aria-live', 'polite');
        /** @param {Value} value */
        const updateWarning = value => {
            warning.textContent = value === displayDefault ? ''
                : property.options?.find(option => option.value === value)?.warning || property.warning || '';
        };
        updateWarning(initial);
        control.addEventListener('input', () => {
            const value = read();
            updateWarning(value);
            const modified = value !== displayDefault;
            const valid = !modified || accepts(property, value);
            control.setCustomValidity(valid ? '' : 'Enter a value allowed by this property.');
            error.textContent = control.validationMessage;
            if (valid && modified) this.edits.set(path, value);
            else this.edits.delete(path);
            label.classList.toggle('edited', modified);
            const group = label.closest('details');
            group?.classList.toggle('edited', !!group.querySelector('label.edited'));
            const script = group?.parentElement;
            script?.classList.toggle('edited', !!script.querySelector('details.edited'));
            this.dispatchEvent(new Event('advanced-change'));
        });
        label.append(control, warning, error);
        return label;
    }

    /** @returns {DEScriptExposedStateInjection} */
    values() {
        const world = Object.create(null);
        const user = Object.create(null);
        const characters = Object.create(null);
        for (const [path, value] of this.edits) {
            const [, location, id, key] = JSON.parse(path);
            const state = location === 'world' ? world : location === 'user' ? user : (characters[id] ??= Object.create(null));
            state[key] = value;
        }
        return { world, user, characters };
    }
}

customElements.define('app-play-advanced', PlayAdvancedStep);
