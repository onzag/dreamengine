import { InitialSceneSelect } from './game/initial-scene-select.js';
import { initializeNewGame, initializeSavedGame } from './game/initialize.js';
import './game/view.js';
import { playConfirmSound, playHoverSound, stopAllAmbiencesAndStartNewOne } from '../sound.js';
import './dialog.js';

/** Coordinates initialization and hands off once the initial scene is ready. */
export class GameOverlay extends HTMLElement {
    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.initialized = false;
        this.initializingEngine = false;
        /** @type {(() => void) | undefined} */
        this.unsubscribeInform = undefined;
        /** @type {number | undefined} */
        this.infoTimer = undefined;
        /** @type {Promise<{userId: string, lastConversationAndMessageInfo: { conversation: DEConversation | null, message: DEConversationMessage | null }}> | null} */
        this.setupPromise = null;
        /** @type {Promise<unknown> | null} */
        this.sceneStart = null;
        this.failed = false;
        /** @param {Event} event */
        this.onEngineError = event => this.showGameError(/** @type {CustomEvent} */ (event).detail);
        /** @type {HTMLElement | null} */
        this.exitDialog = null;
        /** @type {Array<{ element: HTMLElement, zIndex: string, visibility: string }>} */
        this.controlLayers = [];
    }

    connectedCallback() {
        this.root.innerHTML = `
            <style>
/* Shared geometry and typography; each button keeps its own colors. */
.overlay-button,
.game-action-button {
    appearance: none;
    font: inherit;
    font-size: 2vh;
    line-height: normal;
    letter-spacing: normal;
    text-transform: none;
    padding: 2vh 4vh;
    border-width: 2px;
    border-style: solid;
    border-radius: .5vh;
    text-align: center;
    user-select: none;
    cursor: pointer;
    display: inline-block;
}


:host {
    position: fixed;
    inset: 0;
    display: block;
    z-index: 30;
    font-family: inherit;
    color: #eaf3ff;
}

.game-root {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: #2c426b;
}

.game-content {
    position: absolute;
    inset: 0;
    z-index: 0;
}

.game-info {
    position: absolute;
    bottom: 2vh;
    right: 2vw;
    max-width: 65vw;
    z-index: 4;
    pointer-events: none;
    overflow-wrap: anywhere;
    text-align: right;
    font: 1.65vh/1.4 'LexendDeca', sans-serif;
    color: #fff;
    opacity: .65;
    text-shadow: 0 1px 3px #000, 0 0 5px #000;
    background: rgba(15, 25, 45, .55);
    padding: .5em .8em;
    border-radius: .4em;
}

.game-setup {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: #2c426b;
}

.game-exit {
    position: absolute;
    top: 2vh;
    left: 2vw;
    z-index: 3;
    display: inline-flex;
    align-items: center;
    gap: 0.9vh;
    cursor: pointer;
    backdrop-filter: blur(6px) saturate(140%);
    -webkit-backdrop-filter: blur(6px) saturate(140%);
    box-shadow: 0 0.3vh 1.2vh rgba(0, 0, 0, 0.45);
    transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.12s ease;
    color: #f4dada;
    background: rgba(120, 30, 40, 0.35);
    border-color: rgba(220, 140, 140, 0.45);
}

.game-exit:hover, .game-exit:focus-visible {
    background: rgba(170, 50, 60, 0.55);
    border-color: rgba(255, 180, 180, 0.7);
    color: #fff;
}

.game-exit:active {
    transform: translateY(0.1vh);
}

.game-exit[hidden] {
    display: none;
}

.intro .game-exit {
    background: rgb(120, 30, 40);
    border-color: rgb(120, 30, 40);
    color: #fff;
}

.intro .game-exit:hover, .intro .game-exit:focus-visible {
    background: rgb(170, 50, 60);
    border-color: rgb(170, 50, 60);
}
            </style>
            <main class="game-root">
                <div class="game-content"></div>
                <div class="game-info" role="status" hidden></div>
                <div class="game-setup">
                    <button class="game-exit game-action-button" type="button" aria-label="Exit game" hidden>
                        <svg viewBox="0 0 24 24" width="2.2vh" height="2.2vh" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                            <polyline points="16 17 21 12 16 7"></polyline>
                            <line x1="21" y1="12" x2="9" y2="12"></line>
                        </svg>
                        <span>Wake up</span>
                    </button>
                </div>
            </main>`;
        const exit = this.root.querySelector('.game-exit');
        exit?.addEventListener('mouseenter', playHoverSound);
        exit?.addEventListener('click', () => this.onExitClick());
        for (const element of document.querySelectorAll('.fx, .ambience')) {
            if (element instanceof HTMLElement) {
                this.controlLayers.push({ element, zIndex: element.style.zIndex, visibility: element.style.visibility });
                element.style.zIndex = '50';
                element.style.visibility = 'hidden';
            }
        }
        window.ENGINE_WORKER_CLIENT.addEventListener('engine-error', this.onEngineError);
        this.initialize();
    }

    async initialize() {
        const selector = new InitialSceneSelect();
        const info = /** @type {HTMLElement} */ (this.root.querySelector('.game-info'));
        let waiting = false;
        let setupFinished = false;
        this.unsubscribeInform = window.ENGINE_WORKER_CLIENT.addInformListener((level, message) => {
            if (level !== 'info' || this.failed) return;
            window.clearTimeout(this.infoTimer);
            info.textContent = message;
            if (waiting) {
                selector.setLoadingMessage(message);
            } else {
                info.hidden = false;
                this.infoTimer = window.setTimeout(() => { info.hidden = true; }, 3000);
            }
        });
        selector.addEventListener('phase-change', event => {
            const phase = /** @type {CustomEvent} */ (event).detail.phase;
            this.setSetupPhase(phase);
            if (phase === 'loading' && !setupFinished) {
                waiting = true;
                window.clearTimeout(this.infoTimer);
                info.hidden = true;
                selector.setLoadingMessage(info.textContent || '');
            }
        });
        for (const name of ['world-namespace', 'world-id']) {
            selector.setAttribute(name, this.getAttribute(name) || '');
        }
        const setup = /** @type {HTMLElement} */ (this.root.querySelector('.game-setup'));
        setup.appendChild(selector);
        try {
            const loadingSave = !!this.getAttribute('save-file');
            const introMessages = loadingSave ? Promise.resolve([]) : this.getIntroMessages();
            const ready = loadingSave ? initializeSavedGame(this) : initializeNewGame(this);
            this.setupPromise = ready;
            const initialized = ready.then(() => {
                setupFinished = true;
                waiting = false;
                selector.setLoadingMessage('');
            });
            this.startInitialThemeSong(ready, selector.revealStarted);
            const [result] = await Promise.all([selector.select({ ready: initialized, introMessages }), initialized]);
            if (!this.isConnected || this.failed) return;
            setup.inert = true;
            await this.onInitialSceneSelected(result);
            // Keep the existing screen over the mounted view while its styles
            // and background load, then reveal it without exposing the root.
            await new Promise(resolve => setTimeout(resolve, 100));
            if (!this.isConnected || this.failed) return;
            const fade = setup.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1000,
                easing: 'ease-in-out',
                fill: 'forwards',
            });
            await fade.finished;
            if (!this.isConnected || this.failed) return;
            this.setSetupPhase('ready');
            setup.remove();
        } catch (error) {
            if (!this.isConnected || this.failed) return;
            this.showGameError(error);
            this.dispatchEvent(new CustomEvent('initialization-error', { detail: { error } }));
        }
    }

    /** @param {string} phase */
    setSetupPhase(phase) {
        const isIntro = phase === 'intro';
        this.root.querySelector('.game-root')?.classList.toggle('intro', isIntro);
        const exit = /** @type {HTMLButtonElement | null} */ (this.root.querySelector('.game-exit'));
        if (exit) exit.hidden = !isIntro && phase !== 'select' && phase !== 'loading';
        for (const { element, visibility } of this.controlLayers) {
            element.style.visibility = isIntro ? 'hidden' : visibility;
        }
    }

    async getIntroMessages() {
        const namespace = this.getAttribute('world-namespace') || '';
        const id = this.getAttribute('world-id') || '';
        try {
            const info = await window.ENGINE_WORKER_CLIENT.jsEngineGetInfoMapForScripts({ scripts: [{ namespace, id }] });
            const intro = info?.[`${namespace}/${id}`]?.metadata?.__intro;
            return Array.isArray(intro) ? intro : [];
        } catch (error) {
            console.error('Failed to load world introduction:', error);
            return [];
        }
    }

    /** @param {Promise<{userId: string, lastConversationAndMessageInfo: { conversation: DEConversation | null, message: DEConversationMessage | null }}>} ready @param {Promise<unknown>} revealStarted */
    async startInitialThemeSong(ready, revealStarted) {
        try {
            await ready;
            if (!this.isConnected) return;
            const theme = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['world', 'metadata', 'theme'] });
            if (!theme?.asset) return;
            await revealStarted;
            if (!this.isConnected) return;
            const isSystemAsset = theme.asset.startsWith('@');
            const base = isSystemAsset ? window.DREAMENGINE_DEFAULT_SCRIPTS_HOME : window.DREAMENGINE_HOME;
            const src = `${base}/${isSystemAsset ? theme.asset.slice(1) : theme.asset}`;
            await stopAllAmbiencesAndStartNewOne([
                { id: src, srcs: [{ src, fadeDurationMs: 1000, volume: theme.volume ?? 1 }] },
            ], 1000);
        } catch (error) {
            console.error('Failed to start world theme:', error);
        }
    }

    onExitClick() {
        if (this.exitDialog || document.querySelector('app-dialog')) return;
        this.showExitDialog();
    }

    /** @param {unknown} error */
    showGameError(error) {
        if (!this.isConnected || this.failed) return;
        this.failed = true;
        this.root.querySelector('.game-info')?.remove();
        this.setSetupPhase('error');
        this.root.querySelector('.game-setup')?.remove();
        this.root.querySelector('.game-content')?.replaceChildren();
        this.exitDialog?.remove();
        this.showExitDialog(error instanceof Error ? error.message : String(error));
    }

    /** @param {string} [errorMessage] */
    showExitDialog(errorMessage) {
        const dialog = document.createElement('app-dialog');
        this.exitDialog = dialog;
        dialog.setAttribute('dialog-title', this.failed ? 'Dream interrupted' : 'Wake up?');
        dialog.setAttribute('confirmation', 'true');
        dialog.setAttribute('confirm-text', 'Wake up');
        if (this.failed) {
            dialog.setAttribute('cancel-text-disable', 'true');
            dialog.setAttribute('no-cancel-on-backdrop-click', 'true');
        } else {
            dialog.setAttribute('cancel-text', 'Stay');
        }
        dialog.setAttribute('extra-z-index', '100');
        dialog.textContent = errorMessage ?? 'Are you sure you want to leave the dream? Any unsaved progress will be lost.';
        const close = () => {
            dialog.remove();
            this.exitDialog = null;
        };
        dialog.addEventListener('confirm', () => {
            playConfirmSound();
            close();
            this.dispatchEvent(new CustomEvent('exit', { bubbles: true, composed: true }));
        });
        // app-dialog plays the cancel sound for Stay, Escape and backdrop clicks.
        if (!this.failed) dialog.addEventListener('cancel', close);
        document.body.appendChild(dialog);
        if (this.failed) dialog.shadowRoot?.getElementById('confirm-btn')?.focus();
    }

    /** @param {{ sceneName: string | null, alreadySelected: boolean }} result */
    async onInitialSceneSelected(result) {
        if (result.sceneName && !result.alreadySelected) {
            // The view can render early perspectives while the scene is still starting.
            this.sceneStart = window.ENGINE_WORKER_CLIENT.startScene({ sceneName: result.sceneName });
            this.sceneStart.catch(error => this.showGameError(error));
        }
        if (!this.isConnected) return;

        const readyInfo = await this.setupPromise;
        if (!this.isConnected || this.failed) return;

        if (!readyInfo) {
            throw new Error('Game setup promise was not set');
        }

        const view = document.createElement('app-game-view');
        view.setAttribute('initial-user-id', readyInfo.userId);
        view.setAttribute('initial-conversation-id', readyInfo.lastConversationAndMessageInfo.conversation?.id || '');
        view.setAttribute('initial-message-id', readyInfo.lastConversationAndMessageInfo.message?.id || '');
        const potentialPerspectiveInfo = readyInfo.lastConversationAndMessageInfo.message?.perspectiveByCharacterId[readyInfo.userId];
        view.setAttribute('initial-perspective-id', potentialPerspectiveInfo?.before || '');
        view.addEventListener('wake-up', () => this.onExitClick());
        view.addEventListener('game-error', this.onEngineError);
        this.root.querySelector('.game-content')?.replaceChildren(view);
        this.initialized = true;
        this.dispatchEvent(new CustomEvent('ready', { detail: result }));
    }

    disconnectedCallback() {
        this.unsubscribeInform?.();
        window.clearTimeout(this.infoTimer);
        window.ENGINE_WORKER_CLIENT.removeEventListener('engine-error', this.onEngineError);
        this.exitDialog?.remove();
        this.exitDialog = null;
        const sky = document.querySelector('.sky');
        if (sky instanceof HTMLElement) sky.style.display = 'block';
        for (const { element, zIndex, visibility } of this.controlLayers) {
            element.style.zIndex = zIndex;
            element.style.visibility = visibility;
        }
        this.controlLayers = [];
        stopAllAmbiencesAndStartNewOne([
            { id: 'dream-ambience', srcs: [{ src: window.DREAM_AMBIENCE_CHOSEN, fadeDurationMs: 2000, volume: window.DREAM_AMBIENCE_CHOSEN_VOLUME }] },
        ], 1000).catch(error => console.error('Failed to restore dream ambience:', error));
        // Removing the selectors cancels pending input and intro key listeners.
        this.root.querySelectorAll('app-initial-scene-select').forEach(selector => selector.remove());
        if (!this.setupPromise) return;
        // Interrupt an active rebuild immediately. Other setup and scene writes
        // must settle before closing the database.
        const end = () => window.ENGINE_WORKER_CLIENT.endSimulation();
        const ending = this.initializingEngine ? end() : Promise.allSettled([this.setupPromise, this.sceneStart]).then(end);
        ending.catch(error => console.error('Failed to end simulation:', error));
    }
}

customElements.define('app-game', GameOverlay);
