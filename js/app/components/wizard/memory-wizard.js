import { getRawDatabaseController } from '../../../worker-sandbox/database-controller.js';
import { SQLiteBridge } from '../../../engine/data-management/sqlite-bridge.js';
import { playCancelSound, playConfirmSound, playHoverSound, stopAllAmbiencesAndStartNewOne } from '../../sound.js';

const pageSize = 20;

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

/** @param {DECollectiveMemory} memory @param {string} term */
function memoryCard(memory, term) {
    const card = document.createElement('article');
    card.tabIndex = 0;
    card.dataset.deAriaText = 'true';
    if (memory.conceptTags.length) {
        const heading = document.createElement('h3');
        heading.textContent = memory.conceptTags.join(', ');
        card.append(heading);
    }

    const body = document.createElement('p');
    // Match SQLite's ASCII case folding and keep all user text literal.
    const fold = (/** @type {string} */ text) => text.replace(/[A-Z]/g, letter => letter.toLowerCase());
    const content = memory.content;
    if (term) {
        const folded = fold(content);
        const needle = fold(term);
        let cursor = 0;
        let start = folded.indexOf(needle);
        while (start !== -1) {
            const highlight = document.createElement('mark');
            highlight.textContent = content.slice(start, start + term.length);
            body.append(content.slice(cursor, start), highlight);
            cursor = start + term.length;
            start = folded.indexOf(needle, cursor);
        }
        body.append(content.slice(cursor));
    } else {
        body.textContent = content;
    }
    card.append(body);
    for (const tag of memory.tags) {
        const chip = document.createElement('span');
        chip.textContent = tag;
        card.append(chip);
    }
    const place = [memory.locationName, memory.locationId, memory.locationSlotId].filter(Boolean).join(' / ');
    if (memory.involvedCharacters.length || place) {
        const details = document.createElement('footer');
        if (memory.involvedCharacters.length) details.append('Characters · ' + memory.involvedCharacters.join(', '));
        if (place) {
            const location = document.createElement('div');
            location.textContent = 'Location · ' + place;
            details.append(location);
        }
        card.append(details);
    }
    return card;
}

class MemoryWizard extends HTMLElement {
    root = this.attachShadow({ mode: 'open' });
    bridge = new SQLiteBridge(getRawDatabaseController(), null);
    /** @type {DECollectiveMemory['memoryType']} */
    type = 'belief';
    offset = 0;
    request = 0;
    timer = 0;
    busy = false;
    unsaved = false;
    /** @type {AbortController | null} */
    build = null;

    get namespace() { return this.getAttribute('block-namespace') || ''; }
    get file() { return this.getAttribute('block-file') || ''; }
    get mode() { return getMemoryWizardMode(this.namespace); }
    get readOnly() { return this.mode.readOnly; }

    /** @param {string} id */
    element(id) {
        return /** @type {HTMLElement} */ (this.root.getElementById(id));
    }

    get search() { return /** @type {HTMLInputElement} */ (this.element('search')); }

    async connectedCallback() {
        const { title, readOnly } = this.mode;
        this.toggleAttribute('readonly', readOnly);
        this.root.innerHTML = `
            <link rel="stylesheet" href="${new URL('./memory-wizard.css', import.meta.url)}">
            <app-overlay overlay-title="${title}${readOnly ? ' (Read-only)' : ''}" theme="memory" cancel-text="Go Back">
                <main>
                    <app-overlay-tabs current="0" sections='["Knowledge and Beliefs", "Events"]'></app-overlay-tabs>
                    <div class="tools">
                        <label class="search">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
                            <input id="search" type="search" aria-label="Search memory content" placeholder="Search memory content" data-de-aria-key="f" disabled>
                        </label>
                        ${readOnly ? '' : `
                            <button id="create" data-de-aria-key="n" disabled>+ New memory</button>
                            <button id="build" data-de-aria-key="e" disabled>Prebuild embeddings</button>
                            <button id="retry" hidden>Retry save</button>
                        `}
                    </div>
                    <div id="progress" hidden>
                        <progress aria-label="Embedding progress"></progress>
                        <button id="stop">Cancel</button>
                    </div>
                    <div id="status" role="status"></div>
                    <div class="summary">
                        <strong id="block"></strong>
                        <nav aria-label="Search pages">
                            <button id="previous" disabled>Previous</button>
                            <span id="page" aria-live="polite"></span>
                            <button id="next" disabled>Next</button>
                        </nav>
                    </div>
                    <section id="results" aria-label="Collective memories" data-de-aria-role="scroller">Opening memory block…</section>
                </main>
            </app-overlay>`;
        this.element('block').textContent = this.namespace + ' / ' + this.file;
        this.root.querySelector('app-overlay')?.addEventListener('cancel', () => {
            if (this.busy) {
                this.build?.abort();
                return;
            }
            if (this.unsaved) {
                this.confirmDiscard();
                return;
            }
            playCancelSound();
            this.remove();
        });
        this.root.querySelector('app-overlay-tabs')?.addEventListener('tab-change', event => {
            playConfirmSound();
            this.type = /** @type {CustomEvent} */ (event).detail.newIndex === 0 ? 'belief' : 'event';
            if (!this.search.disabled) this.showSearchResults(0);
        });
        this.search.oninput = () => {
            this.request++;
            this.element('previous').toggleAttribute('disabled', true);
            this.element('next').toggleAttribute('disabled', true);
            window.clearTimeout(this.timer);
            this.timer = window.setTimeout(() => this.showSearchResults(0), 180);
        };
        this.search.onkeydown = event => {
            if (event.key === 'Enter') this.showSearchResults(0);
        };
        this.element('previous').onclick = () => this.showSearchResults(this.offset - pageSize);
        this.element('next').onclick = () => this.showSearchResults(this.offset + pageSize);
        if (!readOnly) {
            this.element('create').onclick = () => this.openMemoryDialog();
            this.element('build').onclick = () => this.prebuild();
            this.element('stop').onclick = () => this.build?.abort();
            this.element('retry').onclick = () => this.saveBlock();
        }
        void stopAllAmbiencesAndStartNewOne([{ id: 'memories', srcs: [
            { src: './sounds/cave.mp3', fadeDurationMs: 1000, volume: 1 },
        ] }], 1000);

        try {
            await this.bridge.loadMemoryBlock(this.namespace, this.file);
            if (!this.isConnected) return this.bridge.closeCurrentDatabase();
            this.search.disabled = false;
            this.setBusy(false);
            await this.showSearchResults(0);
        } catch (error) {
            this.element('results').textContent = 'Could not open memory block. ' + String(error);
        }
    }

    /** @param {number} offset @returns {Promise<void>} */
    async showSearchResults(offset) {
        window.clearTimeout(this.timer);
        const request = ++this.request;
        const term = this.search.value.trim();
        const results = this.element('results');
        const previous = this.element('previous');
        const next = this.element('next');
        previous.toggleAttribute('disabled', true);
        next.toggleAttribute('disabled', true);
        this.offset = Math.max(0, offset);
        results.setAttribute('aria-busy', 'true');
        try {
            const page = await this.bridge.searchCollectiveMemory({
                type: this.type, fullTextMatch: term, limit: pageSize, offset: this.offset,
            });
            if (request !== this.request) return;
            if (!page.results.length && this.offset > 0) {
                return await this.showSearchResults(this.offset - pageSize);
            }
            results.replaceChildren(...page.results.map(memory => {
                const card = memoryCard(memory, term);
                if (!this.readOnly) {
                    card.removeAttribute('data-de-aria-text');
                    card.setAttribute('role', 'button');
                    card.title = 'Edit memory';
                    card.onmouseenter = playHoverSound;
                    card.onclick = () => this.openMemoryDialog(memory);
                    card.onkeydown = event => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            card.click();
                        }
                    };
                }
                return card;
            }));
            if (!page.results.length) {
                results.textContent = term ? 'No matching memories. Try another search.' :
                    this.type === 'belief' ? 'No beliefs in this block yet.' : 'No events in this block yet.';
            }
            results.scrollTop = 0;
            this.element('page').textContent = 'Page ' + (this.offset / pageSize + 1);
            previous.toggleAttribute('disabled', this.offset === 0);
            next.toggleAttribute('disabled', !page.potentiallyMoreResultsAvailable);
        } catch (error) {
            if (request === this.request) results.textContent = 'Search failed. ' + String(error);
        } finally {
            if (request === this.request) results.removeAttribute('aria-busy');
        }
    }

    /** @param {boolean} busy */
    setBusy(busy) {
        this.busy = busy;
        if (this.readOnly) return;
        this.element('create').toggleAttribute('disabled', busy || this.unsaved);
        this.element('build').toggleAttribute('disabled', busy || this.unsaved);
        this.element('retry').hidden = !this.unsaved;
        this.element('retry').toggleAttribute('disabled', busy);
    }

    /** @param {() => Promise<void>} write */
    async transaction(write) {
        await this.bridge.newTransaction();
        try {
            await write();
            await this.bridge.commitTransaction();
        } catch (error) {
            if (this.bridge.hasActiveTransaction()) await this.bridge.rollbackTransaction();
            throw error;
        }
    }

    async saveBlock() {
        this.setBusy(true);
        this.element('status').textContent = 'Saving memory block…';
        try {
            const id = this.bridge.currentDatabaseId;
            const info = await window.API.getDatabaseInfo(this.namespace, this.file);
            if (!id || !info) throw new Error('Memory block unavailable.');
            await window.API.saveDatabaseAsMemoryBlock(id, this.namespace, info.blockName, this.file, info.metadata);
            this.unsaved = false;
            this.element('status').textContent = 'Memory block saved.';
        } catch (error) {
            this.unsaved = true;
            this.element('status').textContent = 'Changes are unsaved. ' + String(error);
        } finally {
            this.setBusy(false);
        }
    }

    confirmDiscard() {
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', 'Discard unsaved changes?');
        dialog.setAttribute('confirmation', 'true');
        dialog.setAttribute('confirm-text', 'Discard');
        dialog.setAttribute('cancel-text', 'Go back');
        dialog.addEventListener('cancel', () => dialog.remove());
        dialog.addEventListener('confirm', () => {
            dialog.remove();
            this.remove();
        });
        document.body.append(dialog);
    }

    /** @param {DECollectiveMemory} [memory] */
    openMemoryDialog(memory) {
        if (this.readOnly || this.busy || this.unsaved) return;
        const memoryType = memory?.memoryType ?? this.type;
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', (memory ? 'Edit ' : 'New ') + memoryType);
        dialog.setAttribute('confirmation', 'true');
        dialog.setAttribute('confirm-text', memory ? 'Save' : 'Create');
        dialog.setAttribute('cancel-text', 'Cancel');
        dialog.innerHTML = `
            <div style="width:min(72vh, 58vw)">
                <app-overlay-input label="Content" aria-key="m" multiline="true" input-placeholder="Write the memory here"></app-overlay-input>
                <app-overlay-input label="Concepts" aria-key="o" input-placeholder="Comma-separated titles"></app-overlay-input>
                <app-overlay-input label="Tags" aria-key="t" input-placeholder="Comma-separated tags"></app-overlay-input>
                <app-overlay-input label="Involved characters" aria-key="i" input-placeholder="Comma-separated IDs"></app-overlay-input>
                <app-overlay-input label="Location ID" aria-key="l" input-placeholder="Optional"></app-overlay-input>
                <app-overlay-input label="Location slot ID" aria-key="s" input-placeholder="Optional"></app-overlay-input>
                <app-overlay-input label="Location name" aria-key="n" input-placeholder="Optional"></app-overlay-input>
            </div>
            <div role="alert" style="color:#ff9797"></div>`;
        const [content, concepts, tags, characters, location, slot, name] =
            /** @type {NodeListOf<HTMLElement & {getValue(): string}>} */ (dialog.querySelectorAll('app-overlay-input'));
        const inputs = { content, conceptTags: concepts, tags, involvedCharacters: characters,
            locationId: location, locationSlotId: slot, locationName: name };
        const keys = /** @type {(keyof typeof inputs)[]} */ (Object.keys(inputs));
        for (const key of keys) {
            const value = memory?.[key];
            inputs[key].setAttribute('input-default-value', Array.isArray(value) ? value.join(', ') : value ?? '');
        }
        const warning = /** @type {HTMLElement} */ (dialog.querySelector('[role=alert]'));
        const list = (/** @type {string} */ text) => [...new Set(text.split(',').map(item => item.trim()).filter(Boolean))];
        dialog.addEventListener('cancel', () => {
            if (!dialog.inert) dialog.remove();
        });
        dialog.addEventListener('confirm', async () => {
            if (dialog.inert || this.busy) return;
            if (!content.getValue().trim()) {
                warning.textContent = 'Enter memory content.';
                warning.scrollIntoView({ block: 'nearest' });
                return;
            }
            dialog.inert = true;
            this.setBusy(true);
            try {
                await this.transaction(async () => {
                    const fields = {
                        memoryType,
                        content: content.getValue().trim(),
                        conceptTags: list(concepts.getValue()),
                        tags: list(tags.getValue()),
                        involvedCharacters: list(characters.getValue()),
                        locationId: location.getValue().trim() || undefined,
                        locationSlotId: slot.getValue().trim() || undefined,
                        locationName: name.getValue().trim() || undefined,
                    };
                    if (memory) {
                        // Preserve untouched values, including whitespace and commas in imported memories.
                        const changed = keys.filter(key => inputs[key].getValue() !== initial[key]);
                        const changes = Object.fromEntries(changed.map(key => [key, fields[key]]));
                        await this.bridge.updateCollectiveMemory(memory.memoryId, changes, { noEmbedding: true });
                    } else {
                        await this.bridge.createCollectiveMemory(fields, { noEmbedding: true });
                    }
                });
                dialog.remove();
                playConfirmSound();
                await this.saveBlock();
                await this.showSearchResults(this.offset);
            } catch (error) {
                warning.textContent = String(error);
                warning.scrollIntoView({ block: 'nearest' });
            } finally {
                dialog.inert = false;
                this.setBusy(false);
            }
        });
        document.body.append(dialog);
        const initial = Object.fromEntries(keys.map(key => [key, inputs[key].getValue()]));
    }

    async prebuild() {
        const id = this.bridge.currentDatabaseId;
        if (!id || this.readOnly || this.busy || this.unsaved) return;
        const controller = new AbortController();
        this.build = controller;
        this.setBusy(true);
        const status = this.element('status');
        const panel = this.element('progress');
        const bar = /** @type {HTMLProgressElement} */ (panel.querySelector('progress'));
        bar.removeAttribute('value');
        panel.hidden = false;
        status.textContent = 'Checking embeddings…';
        try {
            let updated = false;
            await this.transaction(async () => {
                const result = await window.ENGINE_WORKER_CLIENT.rebuildMemoryEmbeddings(id, controller.signal, progress => {
                    bar.max = progress.outOf;
                    bar.value = progress.current;
                    status.textContent = `${progress.targetEmbedding} · Batch ${progress.current} of ${progress.outOf}`;
                });
                controller.signal.throwIfAborted();
                updated = result.updated;
                panel.hidden = true;
                this.build = null;
            });
            if (updated) await this.saveBlock();
            if (!this.unsaved) status.textContent = updated ? 'Embeddings built and saved.' : 'Embeddings are up to date.';
        } catch (error) {
            status.textContent = controller.signal.aborted ? 'Prebuild cancelled.' : 'Prebuild failed. ' + String(error);
        } finally {
            panel.hidden = true;
            this.build = null;
            this.setBusy(false);
        }
    }

    disconnectedCallback() {
        this.request++;
        window.clearTimeout(this.timer);
        this.build?.abort();
        void this.bridge.closeCurrentDatabase();
        void stopAllAmbiencesAndStartNewOne([{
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
