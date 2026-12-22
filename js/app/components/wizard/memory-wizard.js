import { getRawDatabaseController } from '../../../worker-sandbox/database-controller.js';
import { SQLiteBridge } from '../../../engine/data-management/sqlite-bridge.js';
import { playCancelSound, playConfirmSound, stopAllAmbiencesAndStartNewOne } from '../../sound.js';

/** @param {string} namespace */
export function getMemoryWizardMode(namespace) {
    if (!namespace.startsWith('@')) {
        return { readOnly: false, title: 'Memory Builder' };
    }
    if (window.API?.isDevelopment === true) {
        return { readOnly: false, title: 'Internal Memory Builder' };
    }
    return { readOnly: true, title: 'Memory Explorer' };
}

class MemoryWizard extends HTMLElement {
    get mode() {
        return getMemoryWizardMode(this.getAttribute('block-namespace') || '');
    }

    get readOnly() {
        return this.mode.readOnly;
    }

    async connectedCallback() {
        const { title, readOnly } = this.mode;
        this.toggleAttribute('readonly', readOnly);
        const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
        root.innerHTML = `
            <app-overlay overlay-title="${title}${readOnly ? ' (Read-only)' : ''}" theme="memory" cancel-text="Go Back">
                <app-overlay-tabs current="0" sections='["Knowledge and Beliefs", "Events", "Characters"]'>
                </app-overlay-tabs>
            </app-overlay>
        `;
        const overlay = root.querySelector('app-overlay');
        root.querySelector('app-overlay-tabs')?.addEventListener('tab-change', () => playConfirmSound());
        overlay?.addEventListener('cancel', () => {
            playCancelSound();
            this.remove();
        });

        await stopAllAmbiencesAndStartNewOne([{ id: 'memories', srcs:
            [
                { src: './sounds/cave.mp3', fadeDurationMs: 1000, volume: 1 },
            ],
        }], 1000);

        const ownSQLiteBridge = new SQLiteBridge(getRawDatabaseController(), null);

        try {
            await ownSQLiteBridge.loadMemoryBlock(this.getAttribute('block-namespace') || '', this.getAttribute('block-file') || '');
            this.showSearchResults("");
        } catch (error) {
            console.error('Failed to load memory block:', error);
            const warning = document.createElement('app-overlay-input-warning');
            const message = error instanceof Error ? error.message : String(error);
            warning.textContent = `Failed to load memory block: ${message}`;
            overlay?.append(warning);
        }
    }

    async showSearchResults(searchTerm) {
        
    }

    async disconnectedCallback() {
        await stopAllAmbiencesAndStartNewOne([{
            id: 'dream-ambience',
            srcs: [{
                src: window.DREAM_AMBIENCE_CHOSEN,
                fadeDurationMs: 2000,
                volume: window.DREAM_AMBIENCE_CHOSEN_VOLUME
            }]
        }], 1000);
    }
}

customElements.define('app-memory-wizard', MemoryWizard);
