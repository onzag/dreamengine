import './overlay.js';

const configKey = 'user.initialLanguages';

/** @typedef {Exclude<DEMinimalCharacterReference['initialLanguages'][number], string>} Language */
/** @typedef {HTMLElement & {getValue(): string | number | boolean}} OverlayField */

class ProfileLanguages extends HTMLElement {
    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.original = '[]';
    }

    async connectedCallback() {
        /** @type {DEMinimalCharacterReference['initialLanguages']} */
        const languages = await window.API.getConfigValue(configKey) ?? [];
        this.root.innerHTML = `<style>
            :host { display: block; margin: 3vh 0; }
            header, .options { display: flex; flex-wrap: wrap; align-items: center; gap: 1vh 3vh; }
            h3 { margin: 0 auto 0 0; font-size: 4vh; font-weight: inherit; }
            p { margin: 1vh 0; font-size: 2.4vh; }
            .cards { display: grid; gap: 1.5vh; margin-top: 1.5vh; }
            .card {
                padding: 0 2.5vh; min-width: 0; border: 1px solid rgba(204,204,204,.5);
                border-radius: 1vh; background: rgba(0,0,0,.45);
                box-shadow: inset 0 0 2vh rgba(100,0,200,.15);
            }
            .card:focus-within { border-color: #ccc; }
            .fields { display: flex; flex-wrap: wrap; gap: 0 2.5vh; }
            .fields > * { min-width: 0; flex: 1 1 22vh; }
            .fields > .name { flex: 3 1 34vh; }
            .options { border-top: 1px solid rgba(204,204,204,.25); padding: .5vh 0; }
            .options app-overlay-button { margin-left: auto; }
            [role=alert] { color: #ff6b6b; }
            [role=alert]:empty, .cards:not(:empty) + .default { display: none; }
        </style>
        <header><h3>Languages</h3><app-overlay-button aria-key="a">+ Add language</app-overlay-button></header>
        <div class="cards"></div>
        <p class="default" tabindex="0" data-de-aria-text="true">If you leave this list empty, English will be your native language.</p>
        <p role="alert"></p>`;
        this.root.querySelector('header app-overlay-button')?.addEventListener('button-click', () => {
            const name = this.addCard({ name: '', fluency: 1, native: !this.root.querySelector('.card'), sign: false, recognized: true });
            name.shadowRoot?.querySelector('input')?.focus();
        });
        for (const language of languages) {
            this.addCard(typeof language === 'string'
                ? { name: language, native: true, fluency: 1, sign: false, recognized: true }
                : language);
        }
        this.original = JSON.stringify(this.getValue());
        this.root.querySelector('.cards')?.addEventListener('input-detected', () => this.hasErrorsPresent());
    }

    /** @param {Language} language */
    addCard(language) {
        const card = document.createElement('section');
        card.className = 'card';
        card.innerHTML = `<div class="fields">
            <app-overlay-input class="name" label="Language" input-placeholder="e.g. english" input-enforce-lowercase="true"></app-overlay-input>
            <app-overlay-input class="fluency" label="Fluency" input-type="number" input-is-percentage="true" input-number-step="0.01"></app-overlay-input>
        </div>
        <div class="options">
            <app-overlay-input-boolean class="native" label="Native"></app-overlay-input-boolean>
            <app-overlay-input-boolean class="sign" label="Sign language"></app-overlay-input-boolean>
            <app-overlay-button aria-key="x">Remove</app-overlay-button>
        </div>`;
        for (const key of ['name', 'fluency', 'native', 'sign']) {
            card.querySelector('.' + key)?.setAttribute('input-default-value', String(language[/** @type {keyof Language} */ (key)]));
        }
        card.querySelector('app-overlay-button')?.addEventListener('button-click', () => {
            card.remove();
            this.hasErrorsPresent();
        });
        this.root.querySelector('.cards')?.append(card);
        return /** @type {HTMLElement} */ (card.querySelector('.name'));
    }

    /** @returns {Language[]} */
    getValue() {
        return Array.from(this.root.querySelectorAll('.card'), card => {
            const value = (/** @type {string} */ key) => /** @type {OverlayField} */ (card.querySelector('.' + key)).getValue();
            return {
                name: String(value('name')).trim().toLowerCase(),
                fluency: Number(value('fluency')),
                native: Boolean(value('native')),
                sign: Boolean(value('sign')),
                recognized: true,
            };
        });
    }

    hasErrorsPresent() {
        const languages = this.getValue();
        const names = languages.map(language => language.name);
        const missingFluency = Array.from(this.root.querySelectorAll('.fluency')).some(field =>
            !field.shadowRoot?.querySelector('input')?.value);
        const error = names.some(name => !name || name === '*') ? 'Enter a name for each language.'
            : new Set(names).size !== names.length ? 'Give each language a distinct name.'
            : missingFluency || languages.some(({ fluency }) => fluency < 0 || fluency > 1)
                ? 'Enter a fluency between 0% and 100%.' : '';
        const alert = this.root.querySelector('[role=alert]');
        if (alert) alert.textContent = error;
        return !!error;
    }

    hasBeenModified() {
        return JSON.stringify(this.getValue()) !== this.original;
    }

    async saveValueToUserData() {
        if (this.hasBeenModified()) await window.API.setConfigValue(configKey, this.getValue());
    }
}

customElements.define('app-profile-languages', ProfileLanguages);
