import { sharedStyles } from './view/shared-styles.js';
﻿import './view/background.js';
import './view/stats.js';
import './view/character-surrounding-view.js';
import './view/message-view.js';
import './view/items-overlay.js';
import './view/menu.js';
import './view/change-notifications.js';
import './view/game-over.js';
import { selectMessagePerspective, isWaitingForAfter } from './view/message-perspective.js';
import { playHoverSound, stopAllAmbiencesAndStartNewOne } from '../../sound.js';

/** Coordinates message selection and hands its stored perspective to every display. */
export class GameView extends HTMLElement {
    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });

        this.currentUserId = this.getAttribute('initial-user-id') || '';
        this.currentConversationId = this.getAttribute('initial-conversation-id') || '';
        this.currentMessageId = this.getAttribute('initial-message-id') || '';
        this.currentPerspectiveId = this.getAttribute('initial-perspective-id') || '';

        /**
         * @type {DEPerspective | null}
         */
        this.currentPerspective = null;
        this.identityVersion = 0;
        this.pendingUserSelection = false;
        this.loadedPerspectiveId = '';
        this.changeNotificationKey = '';
        this.lifecycle = 0;
        this.perspectiveVersion = 0;
        this.perspectiveUpdateQueued = false;
        /** @type {Promise<void> | null} */
        this.pendingPerspectiveUpdate = null;
        /** @type {Animation | null} */
        this.blackOverlayAnimation = null;

        /**
         * @type {DEConversation | null}
         */
        this.currentConversation = null;
        /**
         * @type {DEConversationMessage | null}
         */
        this.currentConversationMessage = null;
        /**
         * @type {DEConversationMessageDialogue | DEConversationMessageNarration | DEConversationMessageThought | null}
         */
        this.currentConversationMessageContent = null;
        /**
         * @type {number}
         */
        this.currentConversationMessageContentIndex = -1;

        /**
         * @type {DEConversation | null}
         */
        this.nextConversation = null;
        /**
         * @type {DEConversationMessage | null}
         */
        this.nextConversationMessage = null;
        /**
         * @type {DEConversationMessageDialogue | DEConversationMessageNarration | DEConversationMessageThought | null}
         */
        this.nextConversationMessageContent = null;
        /**
         * @type {number}
         */
        this.nextConversationMessageContentIndex = -1;

        /**
         * @type {DEConversation | null}
         */
        this.prevConversation = null;
        /**
         * @type {DEConversationMessage | null}
         */
        this.prevConversationMessage = null;
        /**
         * @type {DEConversationMessageDialogue | DEConversationMessageNarration | DEConversationMessageThought | null}
         */
        this.prevConversationMessageContent = null;
        /**
         * @type {number}
         */
        this.prevConversationMessageContentIndex = -1;
    }

    async recalculateMessageView(recalculatePrev = true, recalculateCurrent = true, recalculateNext = true) {
        // can't do without this
        if (!this.currentUserId) return;
        const identityVersion = this.identityVersion;
        const lifecycle = this.lifecycle;
        const isCurrent = () => identityVersion === this.identityVersion && lifecycle === this.lifecycle && this.isConnected;

        if (!this.currentConversationId || !this.currentMessageId) {
            /**
             * @type {{conversation: DEConversation | null, message: DEConversationMessage | null} | null}
             */
            const firstValue =
                await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['utils', 'conversations', 'getFirstConversationAndMessageForCharacter'], call: [this.currentUserId] });
            if (!isCurrent()) return;

            if (firstValue) {
                this.currentConversationId = firstValue.conversation?.id || '';
                this.currentMessageId = firstValue.message?.id || '';

                this.currentConversation = firstValue.conversation || null;
                this.currentConversationMessage = firstValue.message || null;
                this.currentConversationMessageContent = firstValue.message?.perspectiveMessageByCharacterId?.[this.currentUserId]?.[0] || null;
                this.currentConversationMessageContentIndex = 0;
                this.selectCurrentPerspective();
            }
        }

        if (this.currentConversationId && this.currentMessageId) {
            if (recalculateCurrent) {
                const conversation = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['utils', 'conversations', 'getConversation'], call: [this.currentConversationId] });
                if (!isCurrent()) return;
                this.currentConversation = conversation;
                this.currentConversationMessage = this.currentConversation?.messages?.find(m => m.id === this.currentMessageId) || null;
                const contents = this.currentConversationMessage?.perspectiveMessageByCharacterId?.[this.currentUserId] || [];
                this.currentConversationMessageContentIndex = contents.length
                    ? Math.max(0, Math.min(this.currentConversationMessageContentIndex, contents.length - 1)) : -1;
                this.currentConversationMessageContent = contents[this.currentConversationMessageContentIndex] || null;
                this.selectCurrentPerspective();
            }

            if (recalculateNext) {
                const nextIndex = this.currentConversationMessageContentIndex + 1;
                const nextContent = this.currentConversationMessage?.perspectiveMessageByCharacterId?.[this.currentUserId]?.[nextIndex];
                if (nextContent) {
                    this.nextConversation = this.currentConversation;
                    this.nextConversationMessage = this.currentConversationMessage;
                    this.nextConversationMessageContent = nextContent;
                    this.nextConversationMessageContentIndex = nextIndex;
                } else {
                    /**
                     * @type {{conversation: DEConversation | null, message: DEConversationMessage | null} | null}
                     */
                    const nextValue =
                        await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['utils', 'conversations', 'getNextConversationAndMessageForCharacter'], call: [this.currentUserId, this.currentConversationId, this.currentMessageId] });
                    if (!isCurrent()) return;

                    this.nextConversation = nextValue?.conversation || null;
                    this.nextConversationMessage = nextValue?.message || null;
                    this.nextConversationMessageContent = nextValue?.message?.perspectiveMessageByCharacterId?.[this.currentUserId]?.[0] || null;
                    this.nextConversationMessageContentIndex = this.nextConversationMessageContent ? 0 : -1;
                }
            }

            if (recalculatePrev) {
                const prevIndex = this.currentConversationMessageContentIndex - 1;
                const prevContent = this.currentConversationMessage?.perspectiveMessageByCharacterId?.[this.currentUserId]?.[prevIndex];
                if (prevContent) {
                    this.prevConversation = this.currentConversation;
                    this.prevConversationMessage = this.currentConversationMessage;
                    this.prevConversationMessageContent = prevContent;
                    this.prevConversationMessageContentIndex = prevIndex;
                } else {
                    /**
                     * @type {{conversation: DEConversation | null, message: DEConversationMessage | null} | null}
                     */
                    const prevValue =
                        await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['utils', 'conversations', 'getPreviousConversationAndMessageForCharacter'], call: [this.currentUserId, this.currentConversationId, this.currentMessageId] });
                    if (!isCurrent()) return;

                    this.prevConversation = prevValue?.conversation || null;
                    this.prevConversationMessage = prevValue?.message || null;
                    this.prevConversationMessageContentIndex = (prevValue?.message?.perspectiveMessageByCharacterId?.[this.currentUserId]?.length || 0) - 1;
                    this.prevConversationMessageContent = prevValue?.message?.perspectiveMessageByCharacterId?.[this.currentUserId]?.[this.prevConversationMessageContentIndex] || null;
                }
            }
        }
    }

    async goPrevMessage() {
        await this.pendingPerspectiveUpdate;
        if (!this.prevConversation || !this.prevConversationMessage || !this.prevConversationMessageContent) return;

        this.currentConversationId = this.prevConversation.id;
        this.currentMessageId = this.prevConversationMessage.id;

        this.nextConversation = this.currentConversation;
        this.nextConversationMessage = this.currentConversationMessage;
        this.nextConversationMessageContentIndex = this.currentConversationMessageContentIndex;
        this.nextConversationMessageContent = this.currentConversationMessageContent;

        this.currentConversation = this.prevConversation;
        this.currentConversationMessage = this.prevConversationMessage;
        this.currentConversationMessageContentIndex = this.prevConversationMessageContentIndex;
        this.currentConversationMessageContent = this.prevConversationMessageContent;

        this.selectCurrentPerspective();

        await this.recalculateMessageView(true, false, false);
        await this.renderCurrentPerspective();
    }

    async goNextMessage() {
        await this.pendingPerspectiveUpdate;
        if (!this.nextConversation || !this.nextConversationMessage || !this.nextConversationMessageContent) return;

        this.currentConversationId = this.nextConversation.id;
        this.currentMessageId = this.nextConversationMessage.id;

        this.prevConversation = this.currentConversation;
        this.prevConversationMessage = this.currentConversationMessage;
        this.prevConversationMessageContentIndex = this.currentConversationMessageContentIndex;
        this.prevConversationMessageContent = this.currentConversationMessageContent;

        this.currentConversation = this.nextConversation;
        this.currentConversationMessage = this.nextConversationMessage;
        this.currentConversationMessageContentIndex = this.nextConversationMessageContentIndex;
        this.currentConversationMessageContent = this.nextConversationMessageContent;

        this.selectCurrentPerspective();

        await this.recalculateMessageView(false, false, true);
        await this.renderCurrentPerspective();
    }

    async connectedCallback() {
        this.lifecycle++;
        this.currentPerspective = null;
        this.loadedPerspectiveId = '';
        this.controller?.abort();
        this.unsubscribe?.();
        this.currentUserId = this.getAttribute('initial-user-id') || '';
        this.currentConversationId = this.getAttribute('initial-conversation-id') || '';
        this.currentMessageId = this.getAttribute('initial-message-id') || '';
        this.currentPerspectiveId = this.getAttribute('initial-perspective-id') || '';

        this.root.innerHTML = `
            <style>
${sharedStyles}
:host {
    position: relative;
    background: #000;
    display: block;
    height: 100%;
    font-family: inherit;
    font-size: max(13px, 1.8vh);
    --ink: #eaf3ff;
    --muted: #bdcfe1;
    --accent: #c9e2ff;
    --border: #c9e2ff;
    --control-height: 4.5vh;
    color: var(--ink);
}
.container {
    position: relative;
    height: 100%;
    display: grid;
    grid-template-columns: minmax(0, min(35vh, 45%)) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-areas: "sidebar surroundings" "story story";
    gap: 1vh 2vh;
    overflow: visible;
    isolation: isolate;
    background: #111f23;
}
app-game-background { position: absolute; inset: 0; z-index: -1; }
app-game-stats { display: block; min-width: 0; }
.sidebar { grid-area: sidebar; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 1vh; min-width: 0; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 2vh; }
app-game-character-surrounding-view { grid-area: surroundings; min-width: 0; min-height: 0; padding: 2vh 2vh 2vh 0; margin-top: 7vh; border-top: 1vh solid var(--border); }
.toolbar { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1vh; }
.story { grid-area: story; min-width: 0; display: block; overflow-wrap: anywhere; }
app-game-over { position: absolute; grid-area: 1 / 1 / 2 / -1; inset: 0 0 -1vh; z-index: 5; }
.items-toggle { display: flex; align-items: center; justify-content: space-between; gap: 1.2vh; min-height: var(--control-height); padding: 1vh 2vh; font-size: 2.2vh; }
kbd { font: inherit; font-size: 1.5vh; color: var(--accent); border: 1px solid var(--border); border-radius: .4vh; padding: .1vh .5vh; }
.items-toggle:hover { background-color: rgba(80, 130, 180, .35); }
.items-toggle { min-width: 0; flex-wrap: wrap; overflow-wrap: anywhere; }

.lost-message { display: none; }
:host(.dream-data-lost) .container { background: black; }
:host(.dream-data-lost) :is(.sidebar, app-game-character-surrounding-view, app-game-background) { display: none; }
:host(.dream-data-lost) .lost-message { display: block; grid-area: 1 / 1 / 2 / -1; place-self: center; }
.black-overlay { position: absolute; inset: 0; z-index: 1000; background: #000; }
            </style>
            <div class="container" inert style="visibility: hidden">
                <app-game-background></app-game-background>
                <div class="sidebar">
                    <div class="toolbar">
                        <app-game-menu></app-game-menu>
                        <button class="items-toggle glass" type="button" aria-haspopup="dialog" aria-expanded="false" id="surroundings">Surroundings <kbd>F1</kbd></button>
                    </div>
                    <app-game-stats></app-game-stats>
                </div>
                <app-game-character-surrounding-view></app-game-character-surrounding-view>
                <app-game-over hidden></app-game-over>
                <div class="lost-message" role="status">Dream data lost</div>
                <div class="story">
                    <app-game-message-view></app-game-message-view>
                </div>
            </div>
            <app-game-items-overlay></app-game-items-overlay>
            <app-game-change-notifications></app-game-change-notifications>
            <div class="black-overlay" style="position:absolute;inset:0;background:#000;z-index:1000" aria-hidden="true"></div>`;
        const button = /** @type {HTMLButtonElement} */ (this.root.querySelector('.items-toggle'));
        const overlay = /** @type {import('./view/items-overlay.js').ItemsOverlay} */ (this.root.querySelector('app-game-items-overlay'));
        const messageView = /** @type {import('./view/message-view.js').MessageView} */ (this.root.querySelector('app-game-message-view'));
        const gameOver = /** @type {import('./view/game-over.js').GameOver} */ (this.root.querySelector('app-game-over'));
        gameOver.addEventListener('visibility-change', () => {
            for (const panel of this.root.querySelectorAll('.sidebar, app-game-character-surrounding-view')) {
                /** @type {HTMLElement} */ (panel).inert = !gameOver.hidden;
            }
            if (!gameOver.hidden) overlay.close();
        });
        messageView.onNext = () => this.goNextMessage();
        messageView.onPrev = () => this.goPrevMessage();
        messageView.addEventListener('message-visibility-change', event => {
            if (/** @type {CustomEvent<boolean>} */ (event).detail) this.renderChangeNotifications();
            else this.changeNotifications?.clear();
        });
        messageView.addEventListener('message-input', event => {
            this.onMessageInput(/** @type {CustomEvent<string>} */ (event).detail);
        });
        button.addEventListener('click', () => overlay.show());
        overlay.addEventListener('toggle', () => {
            button.setAttribute('aria-expanded', String(overlay.open));
            const container = /** @type {HTMLElement} */ (this.root.querySelector('.container'));
            container.inert = !this.currentPerspectiveId || overlay.open;
        });
        this.controller = new AbortController();
        button.addEventListener("mouseenter", () => playHoverSound());
        window.addEventListener('keydown', event => {
            if (!this.currentPerspective || event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('app-dialog')) return;
            if (event.key === 'F1' && gameOver.hidden) {
                event.preventDefault();
                if (overlay.open) overlay.close();
                else overlay.show();
            }
        }, { signal: this.controller.signal });

        const client = window.ENGINE_WORKER_CLIENT;
        // Keep input locked through the initial read and the final message refresh.
        messageView.setTurnProcessing(true);
        const unsubscribeThinking = client.addTurnProcessingListener(processing => {
            if (processing) messageView.setTurnProcessing(true);
            else void this.updatePerspective();
        });
        const unsubscribeUpdates = client.addDEObjectUpdatedListener(() => {
            console.log('Perspective update queued due to engine notification.');
            void this.updatePerspective();
        });
        this.unsubscribe = () => { unsubscribeThinking(); unsubscribeUpdates(); };
        void this.updatePerspective();
    }

    /** Follow the engine's active identity without carrying history or input across characters. */
    async synchronizeUser() {
        const lifecycle = this.lifecycle;
        const userId = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ['user'] }) || '';
        if (!this.isConnected || lifecycle !== this.lifecycle) return;
        if (userId !== this.currentUserId) {
            const previousUserId = this.currentUserId;
            this.currentUserId = userId;
            this.identityVersion++;
            this.perspectiveVersion++;
            this.pendingUserSelection = true;
            this.currentConversationId = '';
            this.currentMessageId = '';
            this.currentPerspectiveId = '';
            this.loadedPerspectiveId = '';
            this.currentPerspective = null;
            this.currentConversation = this.nextConversation = this.prevConversation = null;
            this.currentConversationMessage = this.nextConversationMessage = this.prevConversationMessage = null;
            this.currentConversationMessageContent = this.nextConversationMessageContent = this.prevConversationMessageContent = null;
            this.currentConversationMessageContentIndex = this.nextConversationMessageContentIndex = this.prevConversationMessageContentIndex = -1;
            const messageView = /** @type {import('./view/message-view.js').MessageView | null} */ (this.root.querySelector('app-game-message-view'));
            messageView?.resetUser();
            for (const dialog of document.querySelectorAll('app-game-identifier-dialog')) {
                if (/** @type {import('./view/identifier-dialog.js').IdentifierDialog} */ (dialog).currentPerspective?.ownId === previousUserId) dialog.remove();
            }
            await this.renderCurrentPerspective();
        }
        if (!userId || !this.pendingUserSelection || !this.isConnected || lifecycle !== this.lifecycle) return;
        const identityVersion = this.identityVersion;
        const latest = await window.ENGINE_WORKER_CLIENT.queryDEObject({
            path: ['utils', 'conversations', 'getLastConversationAndMessageForCharacter'], call: [userId],
        });
        if (!this.isConnected || lifecycle !== this.lifecycle || identityVersion !== this.identityVersion) return;
        // Keep retrying on updates when the new character has no messages yet.
        if (!latest?.conversation || !latest.message) return;
        this.currentConversationId = latest.conversation.id;
        this.currentMessageId = latest.message.id;
        const contents = latest.message.perspectiveMessageByCharacterId?.[userId] || [];
        this.currentConversationMessageContentIndex = contents.length ? contents.length - 1 : -1;
        this.pendingUserSelection = false;
    }

    /** Serialize engine notifications so an older message query cannot win a race. */
    async updatePerspective() {
        console.log("Updating perspective...");
        this.perspectiveUpdateQueued = true;
        if (this.pendingPerspectiveUpdate) {
            console.log('Perspective update queued while another update is pending.');
            return this.pendingPerspectiveUpdate;
        }
        const lifecycle = this.lifecycle;
        this.pendingPerspectiveUpdate = (async () => {
            while (this.perspectiveUpdateQueued && this.isConnected && lifecycle === this.lifecycle) {
                this.perspectiveUpdateQueued = false;
                try {
                    await this.synchronizeUser();
                    if (!this.isConnected || lifecycle !== this.lifecycle) return;
                    if (!this.pendingUserSelection) await this.recalculateMessageView(true, true, true);
                    if (!this.isConnected || lifecycle !== this.lifecycle) return;
                    if (!this.perspectiveUpdateQueued) {
                        await this.renderCurrentPerspective();
                        if (this.isConnected && lifecycle === this.lifecycle && !this.perspectiveUpdateQueued
                            && !window.ENGINE_WORKER_CLIENT.turnProcessing) {
                            const messageView = /** @type {import('./view/message-view.js').MessageView} */ (this.root.querySelector('app-game-message-view'));
                            messageView.setTurnProcessing(false);
                        }
                    }
                } catch (error) {
                    console.error('Failed to update perspective:', error);
                    if (this.isConnected && lifecycle === this.lifecycle) {
                        this.dispatchEvent(new CustomEvent('game-error', { detail: error }));
                    }
                }
            }
        })();
        try { await this.pendingPerspectiveUpdate; }
        finally {
            this.pendingPerspectiveUpdate = null;
            if (this.perspectiveUpdateQueued && this.isConnected) void this.updatePerspective();
        }
    }

    /** Keep the after snapshot and its notifications confined to the final fragment. */
    selectCurrentPerspective() {
        const selection = selectMessagePerspective(this.currentConversationMessage,
            this.currentUserId, this.currentConversationMessageContentIndex);
        this.currentPerspectiveId = selection.id;
        const key = selection.isAfter ? JSON.stringify([this.currentUserId, this.currentConversationId,
            this.currentMessageId, this.currentConversationMessageContentIndex, selection.id]) : '';
        if (key !== this.changeNotificationKey) {
            this.changeNotifications?.clear();
            this.changeNotificationKey = key;
        }
    }

    get changeNotifications() {
        return /** @type {import('./view/change-notifications.js').ChangeNotifications | null} */ (
            this.root.querySelector('app-game-change-notifications'));
    }

    get waitingForAfter() {
        return isWaitingForAfter(this.currentConversationMessage, this.currentUserId,
            this.currentConversationMessageContentIndex,
            !!this.nextConversationMessageContent);
    }

    renderChangeNotifications() {
        const messageView = /** @type {import('./view/message-view.js').MessageView | null} */ (
            this.root.querySelector('app-game-message-view'));
        if (this.changeNotificationKey && this.currentPerspective && messageView?.messageVisible
            && this.loadedPerspectiveId === this.currentPerspectiveId) {
            this.changeNotifications?.showChanges(this.changeNotificationKey, this.currentPerspective);
        }
    }

    async renderCurrentPerspective() {
        this.selectCurrentPerspective();
        const id = this.currentPerspectiveId;
        // A missing snapshot is retried even when the message's ID has not changed.
        if (this.currentPerspective && id === this.loadedPerspectiveId) {
            this.renderMessageView();
            this.renderChangeNotifications();
            return;
        }
        const version = ++this.perspectiveVersion;
        const perspective = id ? await window.ENGINE_WORKER_CLIENT.queryDEObject({
            path: ['utils', 'characterInfo', 'getStoredPerspective'], call: [id],
        }) : null;
        if (!this.isConnected || version !== this.perspectiveVersion || id !== this.currentPerspectiveId) return;
        this.currentPerspective = perspective;
        this.loadedPerspectiveId = perspective ? id : '';
        this.classList.toggle('dream-data-lost', !!id && !perspective);
        const background = /** @type {import('./view/background.js').Background | null} */ (this.root.querySelector('app-game-background'));
        const surroundings = /** @type {import('./view/character-surrounding-view.js').CharacterSurroundingView | null} */ (this.root.querySelector('app-game-character-surrounding-view'));
        const stats = /** @type {import('./view/stats.js').Stats | null} */ (this.root.querySelector('app-game-stats'));
        const items = /** @type {import('./view/items-overlay.js').ItemsOverlay | null} */ (this.root.querySelector('app-game-items-overlay'));
        background?.updatePerspective(perspective);
        surroundings?.updatePerspective(perspective);
        stats?.updatePerspective(perspective);
        items?.updatePerspective(perspective);

        this.renderMessageView();
        this.renderChangeNotifications();

        const gameOver = /** @type {import('./view/game-over.js').GameOver | null} */ (this.root.querySelector('app-game-over'));
        gameOver?.updatePerspective(perspective?.gameOver ? this.loadedPerspectiveId : '');
        if (perspective && !perspective.gameOver) this.playThemeSongOfPerspective(perspective);

        if (id) this.removePotentialBlackOverlay();
        else this.showBlackOverlay();
    }

    renderMessageView() {
        const messageView = /** @type {import('./view/message-view.js').MessageView | null} */ (this.root.querySelector('app-game-message-view'));
        messageView?.updateMessageView(
            this.currentPerspective,
            this.currentConversation,
            this.currentConversationMessage,
            this.currentConversationMessageContent,
            !!this.prevConversationMessageContent,
            !!this.nextConversationMessageContent,
            this.currentConversationMessageContentIndex,
            this.waitingForAfter,
        );
    }

    /** Placeholder for sending the user's turn to the engine. @param {string} text */
    onMessageInput(text) { console.log('User message:', text); }

    /**
     * @param {DEPerspective} perspective
     */
    async playThemeSongOfPerspective(perspective) {
        try {
            const themeOfLocation = perspective.ownLocation.locationMetadata.themeAlternateByWeather?.[perspective.ownLocation.weatherName] || perspective.ownLocation.locationMetadata.theme;
            const themeOfWorld = perspective.worldMetadata.themeAlternateByWeather?.[perspective.ownLocation.weatherName] || perspective.worldMetadata?.theme;
            const ambienceOfLocation = perspective.ownLocation.locationMetadata.weatherSounds?.[perspective.ownLocation.weatherName];
            const ambienceOfWorld = perspective.worldMetadata.weatherSounds?.[perspective.ownLocation.weatherName];

            /**
             * @type {ThemeSong | null | undefined}
             */
            const themeToPlay = themeOfLocation || themeOfWorld;
            /**
             * @type {ThemeSong | null | undefined}
             */
            const ambienceToPlay = ambienceOfLocation || ambienceOfWorld;

            /**
             * @type {Array<{id: string, srcs: Array<{src: string, fadeDurationMs: number, volume: number}>}>}
             */
            const newGroups = [];

            if (themeToPlay && themeToPlay.asset) {
                const isSystemAsset = themeToPlay.asset.startsWith('@');
                const base = isSystemAsset ? window.DREAMENGINE_DEFAULT_SCRIPTS_HOME : window.DREAMENGINE_HOME;
                const src = `${base}/${isSystemAsset ? themeToPlay.asset.slice(1) : themeToPlay.asset}`;

                newGroups.push({ id: src, srcs: [{ src, fadeDurationMs: 2000, volume: themeToPlay.volume ?? 1 }] });
            }

            if (ambienceToPlay && ambienceToPlay.asset) {
                const isSystemAsset = ambienceToPlay.asset.startsWith('@');
                const base = isSystemAsset ? window.DREAMENGINE_DEFAULT_SCRIPTS_HOME : window.DREAMENGINE_HOME;
                const src = `${base}/${isSystemAsset ? ambienceToPlay.asset.slice(1) : ambienceToPlay.asset}`;

                newGroups.push({ id: src, srcs: [{ src, fadeDurationMs: 2000, volume: ambienceToPlay.volume ?? 1 }] });
            }

            await stopAllAmbiencesAndStartNewOne(newGroups, 2000);
        } catch (error) {
            console.error('Failed to start world theme:', error);
        }
    }

    showBlackOverlay() {
        this.blackOverlayAnimation?.cancel();
        this.blackOverlayAnimation = null;
        const container = /** @type {HTMLElement | null} */ (this.root.querySelector('.container'));
        if (container) { container.inert = true; container.style.visibility = 'hidden'; }
        let overlay = this.root.querySelector('.black-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'black-overlay';
            overlay.setAttribute('aria-hidden', 'true');
            this.root.append(overlay);
        }
    }

    removePotentialBlackOverlay() {
        const container = /** @type {HTMLElement | null} */ (this.root.querySelector('.container'));
        const items = /** @type {import('./view/items-overlay.js').ItemsOverlay | null} */ (this.root.querySelector('app-game-items-overlay'));
        if (container) { container.style.visibility = ''; container.inert = !!items?.open; }
        const overlay = this.root.querySelector('.black-overlay');
        if (!overlay || this.blackOverlayAnimation) return;
        const animation = overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-out', fill: 'forwards' });
        this.blackOverlayAnimation = animation;
        animation.finished.then(() => {
            if (this.blackOverlayAnimation !== animation) return;
            overlay.remove();
            this.blackOverlayAnimation = null;
        }).catch(() => { /* Cancelled when perspective disappears or the view disconnects. */ });
    }

    disconnectedCallback() {
        this.changeNotifications?.clear();
        this.changeNotificationKey = '';
        this.lifecycle++;
        this.perspectiveVersion++;
        this.blackOverlayAnimation?.cancel();
        this.blackOverlayAnimation = null;
        this.controller?.abort();
        this.controller = null;
        this.unsubscribe?.();
        this.unsubscribe = null;
    }
}

customElements.define('app-game-view', GameView);
