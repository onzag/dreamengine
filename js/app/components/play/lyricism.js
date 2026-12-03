import { playConfirmSound } from '../../sound.js';

/** @typedef {Exclude<NonNullable<DENarrationStyle['lyricism']>, 'auto'>} PlayLyricism */

/** @type {Record<PlayLyricism, { label: string, description: string, example: string }>} */
const levels = {
    none: {
        label: 'None',
        description: 'Keeps the original narration.',
        example: 'She closed the door quietly.',
    },
    low: {
        label: 'Low',
        description: 'Adds gentle imagery to about half of narration paragraphs. Keeps dialogue beats as written.',
        example: 'She drew the door shut as softly as a breath.',
    },
    medium: {
        label: 'Medium',
        description: 'Uses the same lyrical style on every narration paragraph and about half of third-person dialogue beats.',
        example: 'She drew the door shut, soft as the last breath of a candle.',
    },
    high: {
        label: 'High',
        description: 'Rewrites every narration paragraph and third-person dialogue beat with lavish prose, bold exaggeration, and mythic imagery.',
        example: 'She drew the door shut with a hush so deep it could have lulled the gods to sleep.',
    },
};

/** @param {string | null} value @returns {PlayLyricism} */
export function normalizePlayLyricism(value) {
    return value === 'low' || value === 'medium' || value === 'high' ? value : 'none';
}

export class PlayLyricismStep extends HTMLElement {
    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        /** @type {PlayLyricism} */
        this.level = 'none';
        this.allowPartyLyricism = false;
        /** @type {DEObject['lyricismAppliesTo']} */
        this.appliesTo = 'user';
        this.effect = '';
    }

    connectedCallback() {
        this.root.innerHTML = `
            <style>
                :host { display: block; }
                * { box-sizing: border-box; }
                section { max-width: 65rem; margin: 0 auto; }
                h2 { margin: 0 0 .5rem; color: #fff1de; font-size: clamp(1.5rem, 3.6vh, 2.5rem); font-weight: 300; }
                p { margin: 0 0 1.25rem; line-height: 1.5; }
                fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
                legend { margin-bottom: .65rem; padding: 0; }
                .levels { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: .75rem; }
                .level {
                    display: grid; grid-template-columns: auto 1fr; align-content: start; gap: .4rem .65rem;
                    padding: .85rem 1rem; border: 1px solid #ffc89655; border-radius: .55rem;
                    background: #1c10257a; cursor: pointer; line-height: 1.4;
                }
                .level:hover, .level:has(:checked) { border-color: #ffb87a; background: #432436; }
                .level input { margin: .25rem 0 0; accent-color: #ffb87a; }
                .description, .example { grid-column: 2; }
                .example { font-style: italic; color: #ffd9b0; overflow-wrap: anywhere; }
                .effect { margin-top: 1.25rem; }
                .scope { margin-top: 1.25rem; }
                .scope select { font: inherit; color: #fff1de; background: #211629; border: 1px solid #ffc89677; border-radius: .45rem; padding: .5rem; }
                .scope p { margin: .5rem 0 0; }
                .effect p { margin: .25rem 0 .5rem; }
                textarea {
                    display: block; width: 100%; padding: .7rem; resize: vertical; font: inherit; color: #fff1de;
                    background: #211629; border: 1px solid #ffc89677; border-radius: .45rem;
                }
                textarea::placeholder { color: #cbb8c2; }
                :focus-visible { outline: 2px solid #ffb87a; outline-offset: 3px; }
            </style>
            <section aria-labelledby="lyricism-heading">
                <h2 id="lyricism-heading" data-de-aria-text tabindex="0">Lyricism</h2>
                <p id="lyricism-help" data-de-aria-text tabindex="0">Lyricism controls how poetic and figurative the game's base narration is. Characters may use their own style to match their personalities. Lyrical rewrites require extra AI generation, so higher levels can make turns slower and more expensive.</p>
                <fieldset aria-describedby="lyricism-help">
                    <legend>Lyricism level</legend>
                    <div class="levels">
                        ${Object.entries(levels).map(([value, level]) => `
                            <label class="level">
                                <input type="radio" name="lyricism" value="${value}" aria-labelledby="level-${value}"
                                    aria-describedby="description-${value} example-${value}" ${this.level === value ? 'checked' : ''}>
                                <strong id="level-${value}">${level.label}</strong>
                                <span class="description" id="description-${value}">${level.description}</span>
                                <span class="example" id="example-${value}">“${level.example}”</span>
                            </label>`).join('')}
                    </div>
                </fieldset>
                <div class="scope" hidden>
                    <label for="lyricism-scope">Generate lyrical narration for</label>
                    <select id="lyricism-scope" aria-describedby="scope-help">
                        <option value="user">My character only</option>
                        <option value="party">Entire party</option>
                    </select>
                    <p id="scope-help" aria-live="polite"></p>
                </div>
                <div class="effect" ${this.level === 'none' ? 'hidden' : ''}>
                    <label for="lyrical-effect">Lyrical effect (optional)</label>
                    <p id="effect-help">Give the rewriter an instruction about style, imagery, or tone.</p>
                    <textarea id="lyrical-effect" rows="2" aria-describedby="effect-help"
                        placeholder="eg. Write in a scottish manner with many references to scottish folklore"></textarea>
                </div>
            </section>`;

        const editor = /** @type {HTMLTextAreaElement} */ (this.root.querySelector('#lyrical-effect'));
        const effectField = /** @type {HTMLElement} */ (this.root.querySelector('.effect'));
        editor.value = this.effect;
        this.root.querySelectorAll('input[name="lyricism"]').forEach(radio => {
            radio.addEventListener('change', () => {
                this.level = normalizePlayLyricism(/** @type {HTMLInputElement} */ (radio).value);
                effectField.hidden = this.level === 'none';
                this.updateScope();
                playConfirmSound();
                this.notifyChange();
            });
        });
        this.updateScope();
        const scope = /** @type {HTMLSelectElement} */ (this.root.querySelector('#lyricism-scope'));
        scope.addEventListener('change', () => {
            this.appliesTo = scope.value === 'party' ? 'party' : 'user';
            this.updateScope();
            playConfirmSound();
            this.notifyChange();
        });
        editor.addEventListener('input', () => {
            this.effect = editor.value;
            this.notifyChange();
        });
    }

    updateScope() {
        const field = /** @type {HTMLElement} */ (this.root.querySelector('.scope'));
        field.hidden = !this.allowPartyLyricism || this.level === 'none';
        if (field.hidden) this.appliesTo = 'user';
        const select = /** @type {HTMLSelectElement} */ (this.root.querySelector('#lyricism-scope'));
        select.value = this.appliesTo;
        const help = /** @type {HTMLElement} */ (this.root.querySelector('#scope-help'));
        help.textContent = this.appliesTo === 'party'
            ? 'Build Lyrical Prose for all the characters in the party allowing to read them when you switch bodies. Each additional perspective requires extra AI inference, which can make turns slower and more expensive.'
            : 'Build Lyrical Prose for the character you currently control only.';
    }

    notifyChange() {
        this.dispatchEvent(new CustomEvent('lyricism-change', { detail: { level: this.level, effect: this.effect, appliesTo: this.appliesTo } }));
    }
}

customElements.define('app-play-lyricism', PlayLyricismStep);
