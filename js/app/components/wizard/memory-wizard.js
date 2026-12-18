import { playCancelSound, playConfirmSound, stopAllAmbiencesAndStartNewOne } from '../../sound.js';

/** @param {string} namespace */
export function getMemoryWizardMode(namespace) {
    return namespace.startsWith('@')
        ? { readOnly: true, title: 'Memory Explorer' }
        : { readOnly: false, title: 'Memory Builder' };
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
        root.querySelector('app-overlay-tabs')?.addEventListener('tab-change', () => playConfirmSound());
        root.querySelector('app-overlay')?.addEventListener('cancel', () => {
            playCancelSound();
            this.remove();
        });

        await stopAllAmbiencesAndStartNewOne([{ id: 'memories', srcs:
            [
                { src: './sounds/cave.mp3', fadeDurationMs: 1000, volume: 1 },
            ],
        }], 1000);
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
