import { playConfirmSound, playHoverSound } from '../../sound.js';
import { GameIntro } from './intro.js';
import '../world-image.js';

/**
 * Owns the intro, loading screen and initial-scene picker. It never starts a
 * scene or initializes the engine; select() returns control to the caller.
 */
export class InitialSceneSelect extends HTMLElement {
    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.controller = new AbortController();
        /** @type {() => void} */
        this.finishIntro = () => {};
        this.introFinished = new Promise(resolve => { this.finishIntro = () => resolve(undefined); });
        /** @type {() => void} */
        this.beginReveal = () => {};
        this.revealStarted = new Promise(resolve => { this.beginReveal = () => resolve(undefined); });
    }

    disconnectedCallback() {
        this.controller.abort();
        this.finishIntro();
        this.beginReveal();
    }

    /**
     * Play the intro while setup runs. The overlay observes both promises
     * immediately, and scene queries must wait for setup to finish.
     * @param {{ ready: Promise<unknown>, introMessages: Promise<Array<{ title?: string, subtitle?: string, delay?: number }>> }} options
     * @returns {Promise<{ sceneName: string | null, alreadySelected: boolean }>}
     */
    async select({ ready, introMessages }) {
        this.render();
        const signal = this.controller.signal;
        const fade = /** @type {HTMLElement} */ (this.root.querySelector('.light-fade'));
        const messages = await introMessages;
        signal.throwIfAborted();
        if (messages.length) {
            const intro = new GameIntro();
            fade.appendChild(intro);
            await intro.play(messages);
        } else {
            await this.wait(1000);
        }
        signal.throwIfAborted();
        fade.classList.add('fade-out');
        this.beginReveal();
        await this.wait(1100);
        fade.remove();
        this.root.querySelector('.game-background-message')?.removeAttribute('hidden');
        this.dispatchEvent(new CustomEvent('phase-change', { detail: { phase: 'loading' } }));
        this.finishIntro();

        await Promise.all([ready, this.wait(1000)]);
        signal.throwIfAborted();
        const selectedScene = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['world', 'selectedScene'] });
        signal.throwIfAborted();
        if (selectedScene) return { sceneName: selectedScene, alreadySelected: true };

        const actualUserName = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['user'] });
        const sceneNames = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['world', 'initialScenes'] });
        /** @type {Record<string, string>} */
        const options = {};
        for (const sceneName of sceneNames || []) {
            signal.throwIfAborted();
            options[sceneName] = await window.ENGINE_WORKER_CLIENT.callCharOnlyTemplate({
                path: ['world', 'scenes', sceneName, 'narration'],
                characterId: actualUserName,
                stripIdentifierIds: true,
            });
        }
        signal.throwIfAborted();
        if (!Object.keys(options).length) return { sceneName: null, alreadySelected: false };
        return { sceneName: await this.prompt(options), alreadySelected: false };
    }

    /** @param {string} message */
    setLoadingMessage(message) {
        const progress = this.root.querySelector('.game-loading-progress');
        if (progress) progress.textContent = message;
    }

    /** @param {number} ms */
    wait(ms) {
        const signal = this.controller.signal;
        return new Promise((resolve, reject) => {
            signal.throwIfAborted();
            const abort = () => { clearTimeout(timer); reject(signal.reason); };
            const timer = setTimeout(() => {
                signal.removeEventListener('abort', abort);
                resolve(undefined);
            }, ms);
            signal.addEventListener('abort', abort, { once: true });
        });
    }

    /** @param {Record<string, string>} options @param {string} [heading] @returns {Promise<string>} */
    prompt(options, heading = 'How does the dream begin?') {
        const signal = this.controller.signal;
        signal.throwIfAborted();
        this.dispatchEvent(new CustomEvent('phase-change', { detail: { phase: 'select' } }));
        this.root.querySelector('.game-background-message')?.remove();
        const picker = document.createElement('section');
        picker.className = 'game-scene-picker';
        picker.setAttribute('aria-label', 'Choose an initial scene');
        picker.innerHTML = `
            <div class="game-scene-picker-title">How does the dream begin?</div>
            <div class="game-scene-picker-list"></div>
            <div class="game-scene-picker-footer">
                <button class="game-scene-picker-begin game-action-button" type="button" disabled>Begin</button>
            </div>`;
        const list = /** @type {HTMLElement} */ (picker.querySelector('.game-scene-picker-list'));
        const title = picker.querySelector('.game-scene-picker-title');
        if (title) title.textContent = heading;
        const begin = /** @type {HTMLButtonElement} */ (picker.querySelector('.game-scene-picker-begin'));
        /** @type {string | null} */
        let selected = null;
        for (const [name, narration] of Object.entries(options)) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'game-scene-option';
            button.dataset.scene = name;
            button.setAttribute('aria-pressed', 'false');
            const title = document.createElement('div');
            title.className = 'game-scene-option-title';
            title.textContent = name;
            const description = document.createElement('div');
            description.className = 'game-scene-option-desc';
            description.textContent = narration;
            button.append(title, description);
            button.addEventListener('mouseenter', playHoverSound, { signal });
            button.addEventListener('click', () => {
                if (selected === name) return;
                playConfirmSound();
                selected = name;
                for (const option of list.children) {
                    option.classList.toggle('selected', option === button);
                    option.setAttribute('aria-pressed', String(option === button));
                }
                begin.disabled = false;
            }, { signal });
            list.appendChild(button);
        }
        this.root.querySelector('.game-background')?.appendChild(picker);
        begin.addEventListener('mouseenter', () => { if (!begin.disabled) playHoverSound(); }, { signal });
        return new Promise((resolve, reject) => {
            const abort = () => reject(signal.reason);
            signal.addEventListener('abort', abort, { once: true });
            begin.addEventListener('click', () => {
                if (selected === null) return;
                signal.removeEventListener('abort', abort);
                playConfirmSound();
                resolve(selected);
            }, { signal, once: true });
        });
    }

    render() {
        this.dispatchEvent(new CustomEvent('phase-change', { detail: { phase: 'intro' } }));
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


:host { position: absolute; inset: 0; display: block; }
[hidden] { display: none !important; }
.light-fade { position: absolute; inset: 0; z-index: 2; opacity: 1; transition: opacity 1s ease; background: white; }
.light-fade.fade-out { opacity: 0; pointer-events: none; }

/* Background image (placeholder: default-world image). Sits inside main so
   it shrinks naturally when the sidebar is open. The image is rendered by
   <app-asset-image> as a child element so that animating it does not affect
   the .game-background-message overlay. */
.game-background {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 0;
    overflow: hidden;
}

.game-background-image {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 0;
    transform-origin: center center;
}

/* Strip the world-image's portrait-style framing so it can act as a true
   edge-to-edge background. */
.game-background-image::part(asset-image-container) {
    border: none;
    border-radius: 0;
    box-shadow: none;
    background-color: transparent;
}

.game-background-image::part(asset-image) {
    border: none;
    border-radius: 0;
    object-fit: cover;
    width: 100%;
    height: 100%;
}

.game-background-loading {
    animation: bg-slow-zoom 8s ease-out 1s forwards;
}

@keyframes bg-slow-zoom {
    from { transform: scale(1); }
    to   { transform: scale(1.1); }
}

.game-background-message {
    font-family: 'LexendDeca', sans-serif;
    position: relative;
    z-index: 1;
    color: rgba(234, 243, 255, 0.88);
    user-select: none;
    text-align: center;
    text-shadow: 0 0 1px black, 0 0 1px black, 0 0 1px black, 0 0 1px black, 0 0 1px black;
    background: rgba(255, 255, 255, 0.1);
    padding: 2vh;
    width: 100vw;
    backdrop-filter: blur(10px);
    border-bottom: solid 1vh;
}

@media (prefers-reduced-motion: no-preference) {
    .game-background-message {
        animation: dream-message-in 800ms ease-out both;
    }
}

@keyframes dream-message-in {
    from { opacity: 0; transform: translateY(1.5vh); }
    to   { opacity: 1; transform: translateY(0); }
}

.game-loading-progress:not(:empty) {
    max-width: 85vw;
    margin: 3vh auto 0;
    font-size: 2.6vh;
    overflow-wrap: anywhere;
}

.game-background-message-title {
    font-size: 8vh;
    letter-spacing: 0.18em;
    text-transform: uppercase;
}

.game-background-message-subtitle {
    margin-top: 1vh;
    font-size: 4.4vh;
    letter-spacing: 0.08em;
    color: rgba(220, 232, 250, 0.7);
    font-style: italic;
}

.game-scene-picker {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 1.6vh;
    width: min(70vh, 90%);
    max-height: 80%;
    padding: 2vh 2.2vh;
    border-radius: 1.6vh;
    background: rgba(10, 20, 40, 0.45);
    border: 1px solid rgba(200, 220, 240, 0.35);
    backdrop-filter: blur(18px) saturate(180%);
    -webkit-backdrop-filter: blur(18px) saturate(180%);
    box-shadow: 0 0.6vh 2.4vh rgba(0, 0, 0, 0.45);
    color: #eaf3ff;
}

.game-scene-picker-title {
    font-size: 4vh;
    text-align: center;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: rgba(234, 243, 255, 0.95);
    text-shadow: 0 0 1px black, 0 0 1px black, 0 0 1px black, 0 0 1px black, 0 0 1px black;
}

.game-scene-picker-list {
    display: flex;
    flex-direction: column;
    gap: 1vh;
    overflow-y: auto;
    padding-right: 0.4vh;
}

.game-scene-option {
    text-align: left;
    padding: 1.2vh 1.4vh;
    border-radius: 1vh;
    background: rgba(20, 35, 60, 0.45);
    border: 1px solid rgba(200, 220, 240, 0.25);
    color: #eaf3ff;
    cursor: pointer;
    font: inherit;
    transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}

.game-scene-option:hover {
    background: rgba(60, 100, 150, 0.55);
    border-color: rgba(230, 240, 255, 0.7);
}

.game-scene-option:active {
    transform: translateY(0);
}

.game-scene-option-title {
    font-size: 3vh;
    font-weight: 600;
    letter-spacing: 0.04em;
    margin-bottom: 0.5vh;
}

.game-scene-option-desc {
    font-size: 2vh;
    line-height: 1.4;
    color: rgba(220, 232, 250, 0.8);
}

.game-scene-option.selected {
    background: rgba(80, 140, 210, 0.55);
    border-color: rgba(230, 240, 255, 0.95);
    box-shadow: 0 0 0 0.2vh rgba(140, 190, 240, 0.45) inset, 0 0.3vh 1.2vh rgba(60, 110, 180, 0.4);
}

.game-scene-option.selected .game-scene-option-desc {
    color: rgba(240, 248, 255, 0.95);
    font-style: normal;
}
.game-scene-picker-footer {
    display: flex;
    justify-content: flex-end;
    margin-top: 0.4vh;
}

.game-scene-picker-begin {
    border-color: rgba(200, 220, 240, 0.55);
    background: rgba(80, 130, 180, 0.55);
    color: #eaf3ff;
    cursor: pointer;
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}

.game-scene-picker-begin:hover {
    background: rgba(120, 170, 215, 0.7);
    border-color: rgba(230, 240, 255, 0.9);
    transform: translateY(-0.2vh);
}

.game-scene-picker-begin:active {
    transform: translateY(0);
}

.game-scene-picker-begin:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    background: rgba(80, 100, 120, 0.3);
    border-color: rgba(150, 170, 190, 0.3);
    transform: none;
}
@media (max-width: 600px) { .game-scene-picker { width: 94vw; max-width: 94vw; } }
            </style>
            <div class="game-background">
                <app-asset-image class="game-background-image game-background-loading" default-image="./images/default-world.png"></app-asset-image>
                <div class="game-background-message" role="status" hidden>
                    <div class="game-background-message-title">Entering dream...</div>
                    <div class="game-background-message-subtitle"></div>
                    <div class="game-loading-progress"></div>
                </div>
            </div>
            <div class="light-fade"></div>`;
        const namespace = this.getAttribute('world-namespace') || '';
        const id = this.getAttribute('world-id') || '';
        const subtitle = this.root.querySelector('.game-background-message-subtitle');
        if (subtitle) subtitle.textContent = id;
        this.root.querySelector('app-asset-image')?.setAttribute('image-url',
            `${namespace.startsWith('@') ? '@' : ''}assets/${namespace.replace(/^@/, '')}/${id}/image`);
    }
}

customElements.define('app-initial-scene-select', InitialSceneSelect);
