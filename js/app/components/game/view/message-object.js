import { sharedStyles, identifierLinkStyles } from './shared-styles.js';
import { createNarrationNodes } from './narration.js';
import { getCharacterPortrait, getPerspectiveIndex } from './perspective-data.js';
import { openIdentifierDialog } from './identifier-dialog.js';
import '../../world-image.js';
import './tooltip.js';
import { startPlayTypingSound, stopPlayTypingSound } from '../../../sound.js';

const pauseDots = new Map([['short pause', 1], ['pause', 2], ['medium pause', 2], ['long pause', 3]]);

/** One narration, dialogue or thought value, with a cancellable word-by-word reveal. */
export class MessageObject extends HTMLElement {
    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.innerHTML = `<style>
${sharedStyles}
${identifierLinkStyles}
:host { display: block; }
:host([hidden]), [hidden] { display: none !important; }
article { display: flex; align-items: flex-start; gap: 2vh; min-height: 14vh; }
article[data-type="thought"] { --accent: #b9d9ff; background: rgba(105, 160, 210, .09); }
article[data-type="auditory-hallucination"] { --accent: #e2c6ff; border-radius: .7vh; background: rgba(135, 80, 190, .14); box-shadow: 0 0 1.6vh .3vh rgba(166, 105, 218, .28); }
.hallucination-label { margin-bottom: .6vh; color: #e2c6ff; font-size: 2vh; }
.language-label { margin-bottom: .4vh; color: var(--accent); font-size: 2vh; overflow-wrap: anywhere; }
.body { flex: 1; min-width: 0; }
.thought-label { display: inline-block; max-width: 100%; margin-bottom: .6vh; padding: .25vh .8vh; border: 1px solid rgba(150, 195, 235, .35); border-radius: .4vh; background: rgba(105, 160, 210, .14); font-size: 2vh; line-height: 1.4; color: #b9d9ff; overflow-wrap: anywhere; }
.speaker { width: 14vh; flex: 0 0 14vh; }
app-game-tooltip, app-world-image { display: block; width: 14vh; height: 14vh; }
.name { font-size: 2.2vh; margin-top: .6vh; color: var(--accent); overflow-wrap: anywhere; }
.text { flex: 1; min-width: 0; max-height: 28vh; overflow-y: auto; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 2.5vh; line-height: 1.68; color: rgba(230, 240, 255, .93); letter-spacing: .012em; }
.text[data-type="narration"] { font-style: italic; color: #fff; letter-spacing: .04em; }
.text[data-type="thought"] { color: #c8def5; }
.aside { font-style: italic; color: rgba(255, 224, 165, .86); letter-spacing: .02em; }
.dialogue { font-style: normal; }
.em-dash { color: rgba(230, 240, 255, .7); font-style: normal; white-space: pre; }
.sound { display: inline-block; vertical-align: baseline; margin: 0 .3vh; padding: 0 1vh; border-radius: .5vh; background: rgba(255, 224, 165, .86); color: var(--ink, #eaf3ff); font-style: italic; font-weight: 800; }
.sound.pause { color: #382600; font-style: normal; letter-spacing: .18em; }
.sound:empty { display: none; }
.identifier:empty { display: none; }
</style><article><div class="speaker" hidden>
<app-game-tooltip align-with="top"><app-world-image default-image="./images/default-profile.png" aria-hidden="true"></app-world-image></app-game-tooltip>
<div class="name"></div></div><div class="body"><div class="thought-label" hidden>Thinking...</div><div class="hallucination-label" hidden></div><div class="language-label" hidden></div><div class="text" aria-label="Message"></div></div></article>`;
        this.text = /** @type {HTMLElement} */ (this.root.querySelector('.text'));
        /** @type {DEPerspective | null} */
        this.currentPerspective = null;
        this.contentKey = '';
        this.speakerKey = '';
        this.timer = 0;
        this.cursor = 0;
        /** @type {{node: Text, word: string}[]} */
        this.words = [];
    }

    get streaming() { return this.cursor < this.words.length; }
    connectedCallback() { this.resume(); }
    disconnectedCallback() { this.pause(); }
    pause() { window.clearTimeout(this.timer); this.timer = 0; }

    /**
     * @param {DEPerspective | null} perspective
     * @param {DEConversationMessage} message
     * @param {DEConversationMessage['content'][number]} content
     * @param {string} selectionKey
     */
    updateMessage(perspective, message, content, selectionKey) {
        this.currentPerspective = perspective;
        const hallucination = content.type === 'auditory-hallucination';
        const dialogue = hallucination || content.type === 'dialogue';
        const character = hallucination && perspective && message.characterId !== perspective.ownId
            ? perspective.perspectiveCharacters.find(other => other.characterId === message.characterId)
            : content.type !== 'narration' && perspective && message.characterId
            ? getPerspectiveIndex(perspective).characters.get(message.characterId) : null;
        const voiceName = hallucination ? content.voiceName : undefined;
        const image = getCharacterPortrait(character, message.emotion || 'neutral', voiceName);
        const psychicView = hallucination && perspective && message.characterId !== perspective.ownId;
        const label = psychicView ? `Auditory hallucination of ${character?.nameSimple || 'an unknown character'}` : '';
        const displayType = hallucination && !psychicView ? 'dialogue' : content.type;
        const speaker = {
            visible: content.type !== 'narration', id: hallucination ? '' : character?.characterId || '',
            name: voiceName ?? (character?.nameSimple || 'Unknown speaker'),
            description: hallucination ? '' : character?.externalDescriptionForUser || '',
            image,
        };
        const speakerKey = JSON.stringify(speaker);
        if (speakerKey !== this.speakerKey) {
            this.speakerKey = speakerKey;
            const panel = /** @type {HTMLElement} */ (this.root.querySelector('.speaker'));
            panel.hidden = !speaker.visible;
            const tooltip = /** @type {HTMLElement} */ (this.root.querySelector('app-game-tooltip'));
            tooltip.setAttribute('aria-label', speaker.name);
            tooltip.setAttribute('text', speaker.description);
            for (const [name, value] of Object.entries({
                'identifier-id': speaker.id, 'found-as': 'single-character',
                'tabindex': '0', 'role': 'button', 'aria-haspopup': 'dialog',
            })) {
                if (speaker.id) tooltip.setAttribute(name, value);
                else tooltip.removeAttribute(name);
            }
            this.root.querySelector('app-world-image')?.setAttribute('image-url', speaker.image);
            const name = /** @type {HTMLElement} */ (this.root.querySelector('.name'));
            name.textContent = speaker.name;
        }
        // Snapshot rendered values, never retain object identity or processing metadata.
        const narrationKey = (/** @type {DEConversationMessageNarrationFragment[]} */ fragments) =>
            fragments.map(fragment => typeof fragment === 'string' ? fragment
                : [fragment.text, fragment.identifiers, fragment.foundAs]);
        const renderedFragments = !dialogue ? narrationKey(content.displayFragments ?? content.perceivedFragments ?? content.objectiveFragments)
            : (content.displayFragments ?? content.perceivedFragments ?? content.objectiveFragments).map(fragment => [fragment.type,
                fragment.type === 'sound' ? [fragment.text, fragment.soundInfo?.sound?.replacement] : narrationKey(fragment.fragments)]);
        const language = dialogue && content.language && content.language !== '*' ? content.language : '';
        const key = JSON.stringify([selectionKey, message.id, speaker.name, displayType, label, language, renderedFragments]);
        if (key === this.contentKey) { this.resume(); return; }
        this.contentKey = key;
        this.pause();
        this.text.replaceChildren();
        const article = /** @type {HTMLElement} */ (this.root.querySelector('article'));
        article.dataset.type = displayType;
        const hallucinationLabel = /** @type {HTMLElement} */ (this.root.querySelector('.hallucination-label'));
        hallucinationLabel.textContent = label;
        hallucinationLabel.hidden = !label;
        const languageLabel = /** @type {HTMLElement} */ (this.root.querySelector('.language-label'));
        languageLabel.textContent = language;
        languageLabel.hidden = !language;
        const thoughtLabel = /** @type {HTMLElement} */ (this.root.querySelector('.thought-label'));
        thoughtLabel.hidden = content.type !== 'thought';
        this.text.setAttribute('aria-label', content.type === 'thought' ? 'Thought' : 'Message');
        this.text.dataset.type = displayType;
        this.text.scrollTop = 0;
        const onIdentifier = (/** @type {string} */ id, /** @type {DEConversationMessageFragmentIdentifier['foundAs']} */ foundAs) =>
            openIdentifierDialog(id, foundAs, this, this.currentPerspective);
        if (!dialogue) {
            this.text.append(...createNarrationNodes(content.displayFragments ?? content.perceivedFragments ?? content.objectiveFragments, onIdentifier));
        } else {
            let previousText = '';
            let previousMode = '';
            let soundIndex = 0;
            for (const fragment of content.displayFragments ?? content.perceivedFragments ?? content.objectiveFragments) {
                const span = document.createElement('span');
                span.className = fragment.type === 'narration' ? 'aside' : fragment.type;
                if (fragment.type === 'sound') {
                    soundIndex++;
                    const label = fragment.text.trim().toLowerCase().replace(/\s+/gu, ' ');
                    const dots = pauseDots.get(label);
                    if (dots) {
                        span.classList.add('pause');
                        span.title = label;
                        span.setAttribute('role', 'img');
                        span.setAttribute('aria-label', label);
                        span.textContent = '\u2022'.repeat(dots);
                    } else {
                        if (fragment.soundInfo?.sound?.replacement) {
                            let replacementToUse = "";
                            if (typeof fragment.soundInfo.sound.replacement === "string") {
                                replacementToUse = fragment.soundInfo.sound.replacement;
                            } else if (Array.isArray(fragment.soundInfo.sound.replacement) && fragment.soundInfo.sound.replacement.length > 0) {
                                if (fragment.soundInfo.sound.replacement.length === 1) {
                                    replacementToUse = fragment.soundInfo.sound.replacement[0];
                                } else {
                                    // pick one using pseudorandom selection
                                    const randomId = message.id + "_" + soundIndex;
                                    const lenToMatch = fragment.soundInfo.sound.replacement.length;
                                    let hash = 0x811c9dc5;
                                    for (let i = 0; i < randomId.length; i++) {
                                        hash = Math.imul(hash ^ randomId.charCodeAt(i), 0x01000193);
                                    }
                                    replacementToUse = fragment.soundInfo.sound.replacement[(hash >>> 0) % lenToMatch];
                                }
                            } else {
                                replacementToUse = fragment.text;
                            }
                            span.textContent =
                                // @ts-ignore
                                replacementToUse.replaceAll('{{char}}', () => speaker.name);
                        } else {
                            span.textContent = label;
                        }
                    }
                } else {
                    span.append(...createNarrationNodes(fragment.fragments, onIdentifier));
                }
                const text = span.textContent || '';
                if (!text.trim()) continue;
                // Sounds belong to the spoken run. Outer blocks supply no spacing;
                // inner text/identifier fragments already contain their own spacing.
                const mode = fragment.type === 'narration' ? 'narration' : 'dialogue';
                if (previousText) {
                    const before = /\s$/u.test(previousText) ? '' : ' ';
                    if (previousMode !== mode) {
                        const dash = document.createElement('span');
                        dash.className = 'em-dash';
                        dash.textContent = `${before}\u2014${/^\s/u.test(text) ? '' : ' '}`;
                        this.text.append(dash);
                    } else if (before && !/^\s/u.test(text)) {
                        this.text.append(document.createTextNode(' '));
                    }
                }
                this.text.append(span);
                previousText = text;
                previousMode = mode;
            }
        }
        this.words = [];
        this.cursor = 0;
        const walker = document.createTreeWalker(this.text, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            const textNode = /** @type {Text} */ (node);
            for (const word of textNode.data.match(/\s*\S+\s*|\s+/gu) || []) this.words.push({ node: textNode, word });
            textNode.data = '';
        }
        this.text.querySelectorAll('.identifier').forEach(link => { /** @type {HTMLElement} */ (link).tabIndex = -1; });
        this.notify();
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.finish();
        else this.resume();
    }

    resume() {
        if (!this.isConnected || this.timer || !this.streaming) return;
        startPlayTypingSound();
        this.timer = window.setTimeout(() => {
            this.timer = 0;
            this.revealWord();
            if (this.streaming) this.resume();
            else { stopPlayTypingSound(); this.notify(); }
        }, 65);
    }

    revealWord() {
        const word = this.words[this.cursor++];
        if (!word) return;
        const atBottom = this.text.scrollTop + this.text.clientHeight >= this.text.scrollHeight - 4;
        word.node.appendData(word.word);
        const link = word.node.parentElement?.closest('.identifier');
        if (link instanceof HTMLElement) link.tabIndex = 0;
        if (atBottom) this.text.scrollTop = this.text.scrollHeight;
    }

    finish() {
        this.pause();
        const atBottom = this.text.scrollTop + this.text.clientHeight >= this.text.scrollHeight - 4;
        while (this.streaming) {
            const { node, word } = this.words[this.cursor++];
            node.appendData(word);
        }
        this.text.querySelectorAll('.identifier').forEach(link => { /** @type {HTMLElement} */ (link).tabIndex = 0; });
        if (atBottom) this.text.scrollTop = this.text.scrollHeight;
        this.notify();
        stopPlayTypingSound();
    }

    notify() { this.dispatchEvent(new Event('stream-change')); }
}
customElements.define('app-game-message-object', MessageObject);
