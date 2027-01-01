import { playCancelSound, playConfirmSound, playHoverSound, playSound, stopNarration, setAllAmbiencesVolume, stopAllAmbiencesAndStartNewOne } from '../sound.js';
import { VOICE_ADAPTERS } from '../../engine/voice/all.js';
import { PlayWorldStep } from './play/world.js';
import { PlayLoadNewStep } from './play/load-new.js';
import { PlayPartyStep } from './play/party.js';
import { PlayIdentityStep } from './play/identity.js';
import { PlayLyricismStep, normalizePlayLyricism } from './play/lyricism.js';
import { PlayNarrationStep } from './play/narration.js';
import { PlayAdvancedStep } from './play/advanced.js';

/** Hosts the play setup steps and their shared state. */
class PlayOverlay extends HTMLElement {
    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        /** @type {{ path: string } | null} */
        this.selectedWorld = null;
        this.currentStepIndex = 0;
        /** @type {'new' | 'load' | null} */
        this.selectedMode = null;
        /** @type {string | null} */
        this.selectedSaveFile = null;
        this.selectedDreamStability = 'stable';
        /** @type {import('./play/party.js').PartyMember[]} */
        this.selectedPartyCharacters = [];
        /** @type {import('./play/identity.js').IdentitySelection | null} */
        this.selectedIdentity = null;
        /** @type {{name: string, asset: string, scriptKey?: string} | null} */
        this.selectedCharacter = null;
        /** @type {import('./play/identity.js').PlayMode} */
        this.identityMode = 'instruct';
        this.lyricism = normalizePlayLyricism(localStorage.getItem('playLyricism'));
        this.allowPartyLyricism = false;
        /** @type {DEObject['lyricismAppliesTo']} */
        this.lyricismAppliesTo = 'user';
        this.lyricalEffect = localStorage.getItem('playLyricalEffect') ?? '';
        /** @type {Set<string>} */
        this.expandedPartyFolders = new Set();
        /** @type {Map<string, string | number | boolean>} */
        this.propertyEdits = new Map();
        // Rendering and navigation use this list; adding a step needs no index branches.
        /** @type {Array<{id: string, label: string, create: () => HTMLElement, canContinue: () => boolean}>} */
        this.steps = [
            { id: 'world', label: 'World', create: () => this.createWorldStep(), canContinue: () => !!this.selectedWorld },
            { id: 'mode', label: 'Mode', create: () => this.createModeStep(), canContinue: () => this.selectedMode === 'new' && !!this.selectedDreamStability },
            { id: 'party', label: 'Party', create: () => this.createPartyStep(), canContinue: () => true },
            { id: 'identity', label: 'Identity', create: () => this.createIdentityStep(), canContinue: () => !!this.selectedIdentity },
            { id: 'lyricism', label: 'Lyricism', create: () => this.createLyricismStep(), canContinue: () => this.narrationReady },
            { id: 'advanced', label: 'Advanced', create: () => this.createAdvancedStep(), canContinue: () => !!this.advancedStep?.valid },
        ];
        this.startedGame = false;
        this.narrationReady = false;
        /** @type {PlayAdvancedStep | null} */
        this.advancedStep = null;
        this.availabilityVersion = 0;
        this.ambienceLowered = false;
        this.userSelfName = 'Unnamed Dreamer';
        /** @type {import('./play/narration.js').NarrationChoice | null} */
        this.narrationChoice = null;
        this.ambienceId = '';
        /** @type {ReturnType<typeof setTimeout> | null} */
        this.hideSkyTimer = null;
        /** @type {HTMLElement | null} */
        this.sky = null;
        this.previousSkyDisplay = '';
        this.onDocumentKeydown = this.onDocumentKeydown.bind(this);
    }

    connectedCallback() {
        this.root.innerHTML = `
            <link rel="stylesheet" href="${new URL('./play.css', import.meta.url).href}">
            <section class="play-overlay" role="dialog" aria-modal="true" aria-labelledby="play-title"
                data-de-aria-group="static" data-de-aria-group-use-inert data-de-aria-group-active>
                <header class="play-header">
                    <h1 id="play-title" data-de-aria-text tabindex="0">Play</h1>
                    <div class="play-step" aria-current="step"><span>1</span> World</div>
                </header>
                <main class="play-body" data-de-aria-scroller tabindex="-1"></main>
                <footer class="play-footer">
                    <button class="play-back" type="button" aria-label="Back to main menu"
                        data-de-aria-key="x" data-de-aria-action="click">Back</button>
                    <button class="play-start" type="button" disabled>Continue</button>
                </footer>
            </section>`;

        const back = this.root.querySelector('.play-back');
        back?.addEventListener('mouseenter', playHoverSound);
        back?.addEventListener('click', () => this.onBack());
        const next = /** @type {HTMLButtonElement | null} */ (this.root.querySelector('.play-start'));
        next?.addEventListener('mouseenter', () => {
            if (!next.disabled) playHoverSound();
        });
        next?.addEventListener('click', () => this.onContinue());
        this.ambienceId = '';
        this.renderStep();
        this.initializeNarration();
        document.addEventListener('keydown', this.onDocumentKeydown);
        window.addEventListener('scripts-updated', this.onScriptsUpdated);

        this.sky = document.querySelector('.sky');
        this.previousSkyDisplay = this.sky?.style.display || '';
        this.hideSkyTimer = setTimeout(() => {
            if (this.isConnected && this.sky) this.sky.style.display = 'none';
            this.hideSkyTimer = null;
        }, 200);
    }

    async initializeNarration() {
        const version = ++this.availabilityVersion;
        this.narrationReady = false;
        const [enabled, adapter, name, simulationType] = await Promise.allSettled([
            window.API.getConfigValue('voiceEnabled'),
            window.API.getConfigValue('voiceAdapter'),
            window.API.getConfigValue('user.name'),
            window.API.getConfigValue('simulationType'),
        ]);
        if (!this.isConnected || version !== this.availabilityVersion) return;
        const mode = simulationType.status === 'fulfilled' ? simulationType.value?.toLowerCase() : '';
        this.allowPartyLyricism = mode === 'storymaster' || mode === 'disembodied';
        const lyricismStep = /** @type {PlayLyricismStep | null} */ (this.root.querySelector('app-play-lyricism'));
        if (lyricismStep) {
            lyricismStep.allowPartyLyricism = this.allowPartyLyricism;
            lyricismStep.updateScope();
        }
        const adapterName = adapter.status === 'fulfilled' ? adapter.value || 'Vocalizer' : 'Vocalizer';
        this.steps = this.steps.filter(step => step.id !== 'narration');
        if (enabled.status === 'fulfilled' && enabled.value && VOICE_ADAPTERS[adapterName] && typeof window.API.listNarrators === 'function') {
            this.steps.splice(this.steps.length - 1, 0, { id: 'narration', label: 'Narration', create: () => this.createNarrationStep(), canContinue: () => true });
        }
        if (name.status === 'fulfilled' && typeof name.value === 'string' && name.value.trim()) this.userSelfName = name.value;
        this.narrationReady = true;
        if (this.currentStepIndex >= this.steps.length) {
            this.currentStepIndex = this.steps.length - 1;
            this.renderStep();
        } else this.updateFooter();
    }

    renderStep() {
        const body = this.root.querySelector('.play-body');
        const definition = this.steps[this.currentStepIndex];
        if (!body || !definition) return;
        body.replaceChildren(definition.create());
        body.scrollTop = 0;
        const indicator = this.root.querySelector('.play-step');
        if (indicator) {
            const number = document.createElement('span');
            number.textContent = String(this.currentStepIndex + 1);
            indicator.replaceChildren(number, document.createTextNode(` ${definition.label}`));
        }
        const back = this.root.querySelector('.play-back');
        const previous = this.steps[this.currentStepIndex - 1];
        back?.setAttribute('aria-label', previous ? `Back to ${previous.label.toLowerCase()} selection` : 'Back to main menu');
        this.updateFooter();
        this.applyTheme();
        if (definition.id === 'narration') {
            this.ambienceLowered = true;
            setAllAmbiencesVolume(0.3).catch(error => console.error('Failed to lower ambience volume:', error));
        } else this.restoreAmbienceVolume();
    }

    createWorldStep() {
        const step = new PlayWorldStep();
        step.selectedWorld = this.selectedWorld;
        step.addEventListener('world-select', event => {
            const world = /** @type {CustomEvent<{path: string}>} */ (event).detail;
            if (world.path !== this.selectedWorld?.path) {
                this.selectedMode = null;
                this.selectedSaveFile = null;
                this.selectedDreamStability = 'stable';
                this.selectedPartyCharacters = [];
                this.selectedIdentity = null;
                this.selectedCharacter = null;
                this.identityMode = 'instruct';
                this.expandedPartyFolders.clear();
                this.propertyEdits.clear();
            }
            this.selectedWorld = world;
            this.updateFooter();
            this.applyTheme();
        });
        return step;
    }

    createModeStep() {
        const step = new PlayLoadNewStep();
        step.world = this.selectedWorld;
        step.mode = this.selectedMode;
        step.dreamStability = this.selectedDreamStability;
        step.addEventListener('mode-change', event => {
            const detail = /** @type {CustomEvent<{mode: 'new' | 'load', dreamStability: string}>} */ (event).detail;
            this.selectedMode = detail.mode;
            this.selectedSaveFile = null;
            this.selectedDreamStability = detail.dreamStability;
            this.applyTheme();
            this.updateFooter();
        });
        step.addEventListener('save-select', event => {
            if (this.startedGame || this.selectedMode !== 'load') return;
            this.selectedSaveFile = /** @type {CustomEvent<{saveFile: string}>} */ (event).detail.saveFile;
            this.startSavedGame();
        });
        return step;
    }

    createPartyStep() {
        const step = new PlayPartyStep();
        step.world = this.selectedWorld;
        step.selectedPartyCharacters = this.selectedPartyCharacters.map(c => ({ ...c, details: { ...c.details } }));
        step.expandedFolders = this.expandedPartyFolders;
        step.addEventListener('party-change', event => {
            const party = /** @type {CustomEvent<import('./play/party.js').PartyMember[]>} */ (event).detail;
            const chosenId = this.selectedIdentity?.scriptGivenId;
            if (chosenId && this.selectedPartyCharacters.some(c => c.scriptGivenId === chosenId && !c.addedByWorld) &&
                !party.some(c => c.scriptGivenId === chosenId)) {
                this.selectedIdentity = null;
                this.selectedCharacter = null;
            }
            this.selectedPartyCharacters = party;
            this.updateFooter();
        });
        return step;
    }

    createIdentityStep() {
        const step = new PlayIdentityStep();
        step.world = this.selectedWorld;
        step.partyCharacters = this.selectedPartyCharacters.map(c => ({ ...c, details: { ...c.details } }));
        step.selection = this.selectedIdentity ? { ...this.selectedIdentity } : null;
        step.playMode = this.identityMode;
        step.addEventListener('identity-change', event => {
            const detail = /** @type {CustomEvent<{mode: import('./play/identity.js').PlayMode, selection: import('./play/identity.js').IdentitySelection | null, character: {name: string, asset: string, scriptKey?: string} | null}>} */ (event).detail;
            this.identityMode = detail.mode;
            this.selectedIdentity = detail.selection;
            this.selectedCharacter = detail.character;
            this.updateFooter();
        });
        return step;
    }

    get partyScriptGivenIds() {
        return this.selectedPartyCharacters.map(c => c.scriptGivenId);
    }

    createLyricismStep() {
        const step = new PlayLyricismStep();
        step.level = this.lyricism;
        step.allowPartyLyricism = this.allowPartyLyricism;
        step.appliesTo = this.lyricismAppliesTo;
        step.effect = this.lyricalEffect;
        step.addEventListener('lyricism-change', event => {
            const { level, effect, appliesTo } = /** @type {CustomEvent<{level: import('./play/lyricism.js').PlayLyricism, effect: string, appliesTo: DEObject['lyricismAppliesTo']}>} */ (event).detail;
            if (level !== this.lyricism) localStorage.setItem('playLyricism', level);
            if (effect !== this.lyricalEffect) localStorage.setItem('playLyricalEffect', effect);
            this.lyricism = level;
            this.lyricismAppliesTo = appliesTo;
            this.lyricalEffect = effect;
        });
        return step;
    }

    createNarrationStep() {
        const step = new PlayNarrationStep();
        step.addEventListener('narration-change', event => {
            this.narrationChoice = /** @type {CustomEvent<import('./play/narration.js').NarrationChoice>} */ (event).detail;
        });
        return step;
    }

    createAdvancedStep() {
        const step = new PlayAdvancedStep();
        const world = this.selectedWorld;
        if (world) step.imports = [world.path, ...this.selectedPartyCharacters.map(c => c.path)];
        const id = this.selectedIdentity?.scriptGivenId ?? null;
        step.player = { id, name: (id && this.selectedCharacter?.name) || this.userSelfName, asset: (id && this.selectedCharacter?.asset) || 'profile' };
        step.edits = this.propertyEdits;
        step.addEventListener('advanced-change', () => this.updateFooter());
        this.advancedStep = step;
        return step;
    }

    updateFooter() {
        const next = /** @type {HTMLButtonElement | null} */ (this.root.querySelector('.play-start'));
        if (!next) return;
        const definition = this.steps[this.currentStepIndex];
        const last = this.currentStepIndex === this.steps.length - 1;
        next.disabled = this.startedGame || !definition?.canContinue() || (last && !this.narrationReady);
        next.textContent = last || (definition?.id === 'mode' && this.selectedMode === 'load') ? 'Start' : 'Continue';
    }

    onBack() {
        if (this.startedGame) return;
        if (this.currentStepIndex === 0) return this.close();
        playCancelSound();
        this.currentStepIndex -= 1;
        this.renderStep();
    }

    onContinue() {
        if (this.startedGame || !this.steps[this.currentStepIndex]?.canContinue()) return;
        playConfirmSound();
        if (!this.steps[this.currentStepIndex + 1]) {
            this.startGame();
            return;
        }
        this.currentStepIndex += 1;
        this.renderStep();
    }

    applyTheme() {
        const overlay = this.root.querySelector('.play-overlay');
        const stability = this.selectedMode === 'new' ? this.selectedDreamStability : 'stable';
        overlay?.classList.toggle('stability-unstable', stability === 'unstable');
        overlay?.classList.toggle('stability-very-unstable', stability === 'very unstable');
        const id = stability === 'unstable' ? 'awakening-lucid' : stability === 'very unstable' ? 'awakening-astral' : 'awakening-ambience';
        if (id === this.ambienceId || this.startedGame) return;
        this.ambienceId = id;
        stopAllAmbiencesAndStartNewOne([{
            id, srcs: [{ src: `./sounds/${id}.mp3`, fadeDurationMs: stability === 'very unstable' ? 2000 : 1000, volume: 1.5 }],
        }], 1000);
    }

    startSavedGame() {
        if (this.startedGame || !this.selectedWorld || !this.selectedSaveFile || this.selectedMode !== 'load') return;
        this.startGame();
    }

    startGame() {
        if (this.startedGame || !this.selectedWorld) return;
        if (this.selectedMode === 'load' ? !this.selectedSaveFile : this.selectedMode !== 'new' || !this.selectedIdentity || !this.narrationReady) return;
        this.startedGame = true;
        /** @type {PlayNarrationStep | null} */ (this.root.querySelector('app-play-narration'))?.finish();
        stopNarration();
        this.restoreAmbienceVolume();
        this.updateFooter();
        this.root.querySelector('.play-overlay')?.setAttribute('inert', '');
        const fade = document.createElement('div');
        fade.className = 'play-light-fade';
        this.root.appendChild(fade);
        requestAnimationFrame(() => fade.classList.add('visible'));
        setTimeout(() => { if (this.isConnected) playSound('./sounds/transition.mp3', 0.8); }, 300);
        stopAllAmbiencesAndStartNewOne([], 1000);
        this.dispatchEvent(new CustomEvent('start', {
            detail: {
                world: { ...this.selectedWorld },
                mode: this.selectedMode,
                saveFile: this.selectedMode === 'load' ? this.selectedSaveFile : null,
                dreamStability: this.selectedDreamStability,
                identity: this.selectedMode === 'new' && this.selectedIdentity ? { ...this.selectedIdentity } : null,
                character: this.selectedMode === 'new' && this.selectedIdentity?.scriptGivenId === null
                    ? { name: this.userSelfName, asset: 'profile' }
                    : this.selectedCharacter ? { ...this.selectedCharacter } : null,
                partyCharacters: [...this.partyScriptGivenIds],
                ...(this.selectedMode === 'new' && this.propertyEdits.size ? { exposedProperties: this.advancedStep?.values() } : {}),
                lyricism: this.lyricism,
                lyricismAppliesTo: this.allowPartyLyricism && this.lyricism !== 'none' ? this.lyricismAppliesTo : 'user',
                lyricalEffect: this.lyricism === 'none' ? '' : this.lyricalEffect.trim(),
                ...(this.narrationChoice !== null ? { narratorVoice: this.narrationChoice } : {}),
            },
        }));
    }

    /** Keep active selectors current without changing an already running game.
     * @param {Event} event
     */
    onScriptsUpdated = async (event) => {
        if (this.startedGame) return;
        const { path, options } = /** @type {CustomEvent} */ (event).detail;
        if (this.selectedWorld?.path === path) {
            const next = options?.moved?.newPath ?? path;
            const info = await window.ENGINE_WORKER_CLIENT.jsEngineGetInfoMapForScripts({ scripts: [next] });
            if (!this.isConnected || this.startedGame || this.selectedWorld?.path !== path) return;
            if (options?.deleted || options?.moved || info[next]?.type !== 'world' ||
                info[next]?.metadata?.__placeholder || info[next]?.metadata?.__in_progress) {
                // Saves belong to the original path. Require a fresh selection.
                this.selectedWorld = null;
                this.currentStepIndex = 0;
                this.renderStep();
                return;
            }
        }
        const step = this.steps[this.currentStepIndex]?.id;
        if (step === 'world' || step === 'party' || step === 'identity') this.renderStep();
    };

    async disconnectedCallback() {
        window.removeEventListener('scripts-updated', this.onScriptsUpdated);
        this.availabilityVersion += 1;
        document.removeEventListener('keydown', this.onDocumentKeydown);
        stopNarration();
        this.restoreAmbienceVolume();
        if (this.hideSkyTimer !== null) clearTimeout(this.hideSkyTimer);
        this.hideSkyTimer = null;
        if (this.startedGame) return;
        if (this.sky) this.sky.style.display = this.previousSkyDisplay;
        await stopAllAmbiencesAndStartNewOne([{
            id: 'dream-ambience',
            srcs: [{
                src: window.DREAM_AMBIENCE_CHOSEN,
                fadeDurationMs: 2000,
                volume: window.DREAM_AMBIENCE_CHOSEN_VOLUME,
            }],
        }], 1000);
    }

    restoreAmbienceVolume() {
        if (!this.ambienceLowered) return;
        this.ambienceLowered = false;
        setAllAmbiencesVolume(1).catch(error => console.error('Failed to restore ambience volume:', error));
    }

    /** @param {KeyboardEvent} event */
    onDocumentKeydown(event) {
        if (event.key !== 'Escape' || document.querySelector('app-dialog')) return;
        let host = /** @type {HTMLElement} */ (this);
        while (host.getRootNode() instanceof ShadowRoot) {
            host = /** @type {HTMLElement} */ (/** @type {ShadowRoot} */ (host.getRootNode()).host);
        }
        if (document.body.lastElementChild === host) this.close();
    }

    close() {
        if (this.startedGame) return;
        playCancelSound();
        this.dispatchEvent(new CustomEvent('cancel'));
    }
}

customElements.define('app-play', PlayOverlay);
