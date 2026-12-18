import { playCancelSound, playConfirmSound, playHoverSound } from '../../sound.js';
import { getMemoryWizardMode } from '../wizard/memory-wizard.js';

const folderIcon = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2 6a2 2 0 0 1 2-2h5l3 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/>
</svg>`;
const databaseIcon = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <ellipse cx="12" cy="5" rx="8" ry="3"/>
    <path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0"/>
</svg>`;

/** @param {import('../../../db.js').BlockEntry} block */
function showOverview(block) {
    const { title, readOnly } = getMemoryWizardMode(block.namespace);
    const overview = document.createElement('app-overlay');
    overview.setAttribute('overlay-title', 'Memory Block');
    overview.setAttribute('cancel-text', 'Go Back');
    overview.innerHTML = `
        <app-overlay-section section-title="Overview">
            <dl style="display:grid;grid-template-columns:auto 1fr;gap:1.5vh 3vh;font-size:2.5vh;overflow-wrap:anywhere"></dl>
        </app-overlay-section>
        <app-overlay-section section-title="${title}${readOnly ? ' (Read-only)' : ''}">
            <app-overlay-button aria-key="m">Enter ${title}</app-overlay-button>
        </app-overlay-section>
    `;
    const list = overview.querySelector('dl');
    /** @param {string} label @param {unknown} value */
    function addField(label, value) {
        const key = document.createElement('dt');
        key.textContent = label;
        const detail = document.createElement('dd');
        detail.style.margin = '0';
        detail.textContent = typeof value === 'string' ? value : JSON.stringify(value);
        list?.append(key, detail);
    }
    addField('Name', block.blockName);
    addField('Namespace', block.namespace);
    if (block.file !== block.blockName) addField('ID', block.file);
    if (block.metadata && typeof block.metadata === 'object' && !Array.isArray(block.metadata)) {
        for (const [key, value] of Object.entries(block.metadata)) {
            addField(key.charAt(0).toUpperCase() + key.slice(1), value);
        }
    } else if (block.metadata != null) {
        addField('Metadata', block.metadata);
    }
    overview.querySelector('app-overlay-button')?.addEventListener('button-click', () => {
        const wizard = document.createElement('app-memory-wizard');
        wizard.setAttribute('block-namespace', block.namespace);
        wizard.setAttribute('block-id', block.file);
        document.body.append(wizard);
    });
    overview.addEventListener('cancel', () => {
        playCancelSound();
        overview.remove();
    });
    document.body.append(overview);
}

class ManageMemoryBlocks extends HTMLElement {
    root = this.attachShadow({ mode: 'open' });
    namespace = localStorage.getItem('lastMemoryBlockNamespace') || '';
    request = 0;

    connectedCallback() {
        this.root.innerHTML = `
            <style>
                button {
                    border: 0;
                    background: none;
                    font: inherit;
                    font-size: 3vh;
                    cursor: pointer;
                    color: #ccc;
                    padding: 0;
                }
                button:hover, button:focus-visible { color: #FF6B6B; }
                h2 { overflow-wrap: anywhere; }
                .list { display: flex; flex-wrap: wrap; gap: 4vh; margin-top: 4vh; }
                .item { max-width: 30vh; font-size: 4vh; overflow-wrap: anywhere; }
                svg {
                    display: block;
                    width: 16vh;
                    max-width: 100%;
                    margin: 0 auto 2vh;
                    fill: none;
                    stroke: currentColor;
                    stroke-width: 1.5;
                    stroke-linejoin: round;
                }
                small { display: block; opacity: .7; font-size: 2vh; }
            </style>
            <app-overlay-button aria-key="n" play-sound-on-click="false">New Memory Block</app-overlay-button>
            <h2 tabindex="0" data-de-aria-text="true"></h2>
            <button type="button" data-de-aria-key="b" hidden>&lt; Back to Namespaces</button>
            <div class="list" aria-live="polite"></div>
        `;
        this.root.querySelector('app-overlay-button')?.addEventListener('button-click', () => this.createBlock());
        const back = this.root.querySelector('button');
        back?.addEventListener('mouseenter', playHoverSound);
        back?.addEventListener('click', () => {
            playCancelSound();
            this.browse('');
        });
        this.browse(this.namespace);
    }

    /** @param {string} namespace */
    async browse(namespace) {
        this.namespace = namespace;
        localStorage.setItem('lastMemoryBlockNamespace', namespace);
        const request = ++this.request;
        const title = this.root.querySelector('h2');
        const list = this.root.querySelector('.list');
        if (!title || !list) return;
        title.textContent = namespace ? 'Memory Blocks / ' + namespace.replace(/^@/, '(System) ') : 'Memory Blocks';
        this.root.querySelector('button')?.toggleAttribute('hidden', !namespace);
        list.textContent = 'Loading…';
        try {
            const entries = namespace ? await window.API.listMemoryBlocks(namespace)
                : await window.API.listMemoryBlocksNamespaces();
            if (request !== this.request) return;
            list.replaceChildren();
            if (!entries.length) list.textContent = 'No memory blocks found.';
            for (const entry of entries) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'item';
                button.dataset.deAriaKey = 'e';
                if (typeof entry === 'string') {
                    button.innerHTML = folderIcon;
                    if (entry.startsWith('@')) {
                        const badge = document.createElement('small');
                        badge.textContent = 'System';
                        button.append(badge);
                    }
                    button.append(entry.replace(/^@/, ''));
                } else {
                    button.innerHTML = databaseIcon;
                    button.append(entry.blockName);
                }
                button.addEventListener('mouseenter', playHoverSound);
                button.addEventListener('click', () => {
                    playConfirmSound();
                    if (typeof entry === 'string') this.browse(entry);
                    else showOverview(entry);
                });
                list.append(button);
            }
        } catch (error) {
            if (request === this.request) list.textContent = 'Could not list memory blocks. ' + String(error);
        }
    }

    createBlock() {
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', 'New Memory Block');
        dialog.setAttribute('confirmation', 'true');
        dialog.setAttribute('confirm-text', 'Create');
        dialog.setAttribute('cancel-text', 'Cancel');
        dialog.innerHTML = `
            <app-overlay-input label="Namespace" aria-key="s" input-placeholder="e.g. my-world"></app-overlay-input>
            <app-overlay-input label="Memory Block Name" aria-key="n" input-placeholder="e.g. local-history"></app-overlay-input>
            <div role="alert" style="color:#ff9797"></div>
        `;
        const [namespaceInput, nameInput] = /** @type {NodeListOf<HTMLElement & {getValue(): string}>} */ (
            dialog.querySelectorAll('app-overlay-input')
        );
        if (!this.namespace.startsWith('@')) namespaceInput.setAttribute('input-default-value', this.namespace);
        const message = dialog.querySelector('div');
        dialog.addEventListener('cancel', () => {
            if (!dialog.inert) dialog.remove();
        });
        dialog.addEventListener('confirm', async () => {
            if (dialog.inert) return;
            const namespace = namespaceInput.getValue().trim();
            const name = nameInput.getValue().trim();
            dialog.inert = true;
            try {
                if (!namespace || !name) throw new Error('Enter a namespace and a memory block name.');
                if (namespace.startsWith('@')) throw new Error('Namespaces starting with @ are reserved for system blocks.');
                if ([namespace, name].some(value => value === '.' || value.includes('..') || /[\\/:*?"<>|\x00-\x1f]/.test(value))) {
                    throw new Error('Use a valid folder and file name.');
                }
                if (await window.API.getDatabaseInfo(namespace, name)) {
                    throw new Error('A memory block with this name already exists in this namespace.');
                }
                const id = await window.API.newDatabase();
                let filePath;
                try {
                    filePath = await window.API.saveDatabaseAsMemoryBlock(id, namespace, name, name, null, true);
                } finally {
                    await window.API.closeDatabase(id);
                }
                dialog.remove();
                playConfirmSound();
                this.browse(namespace);
                showOverview({ namespace, file: name, blockName: name, metadata: null, filePath });
            } catch (error) {
                if (message) message.textContent = error instanceof Error ? error.message : String(error);
            } finally {
                dialog.inert = false;
            }
        });
        document.body.append(dialog);
    }
}

customElements.define('app-manage-memory-blocks', ManageMemoryBlocks);
