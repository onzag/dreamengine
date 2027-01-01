import { playCancelSound } from '../../sound.js';
import { Explorer } from './explorer.js';
import { getMemoryWizardMode } from '../wizard/memory-wizard.js';

/** @param {import('../../../db.js').BlockEntry} block */
function showOverview(block) {
    const { title, readOnly } = getMemoryWizardMode(block.path);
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
    addField('Path', block.path);
    if (block.metadata && typeof block.metadata === 'object' && !Array.isArray(block.metadata)) {
        for (const [key, value] of Object.entries(block.metadata)) {
            addField(key.charAt(0).toUpperCase() + key.slice(1), value);
        }
    } else if (block.metadata != null) {
        addField('Metadata', block.metadata);
    }
    overview.querySelector('app-overlay-button')?.addEventListener('button-click', () => {
        const wizard = document.createElement('app-memory-wizard');
        wizard.setAttribute('block-path', block.path);
        document.body.append(wizard);
    });
    overview.addEventListener('cancel', () => {
        playCancelSound();
        overview.remove();
    });
    document.body.append(overview);
}

class ManageMemoryBlocks extends Explorer {
    constructor() {
        super('Memory Block');
    }

    async loadEntries() {
        const blocks = await window.API.listMemoryBlocks();
        return blocks.map(block => ({ path: block.path, label: block.blockName }));
    }

    /** @param {string} path */
    async open(path) {
        const info = await window.API.getMemoryBlockInfo(path);
        if (info) showOverview(info);
        else this.reload();
    }
}

customElements.define('app-manage-memory-blocks', ManageMemoryBlocks);
