import { getRawDatabaseController } from '../../../worker-sandbox/database-controller.js';
import { SQLiteBridge } from '../../../engine/data-management/sqlite-bridge.js';
import { millisecondsToTime } from '../../../engine/util/time.js';
import { playCancelSound, playConfirmSound, playHoverSound, stopAllAmbiencesAndStartNewOne } from '../../sound.js';

const pageSize = 20;
const intelligenceLevels = [
    { value: 0, label: 'No intelligence required' },
    { value: 0.2, label: 'Low intelligence required' },
    { value: 0.4, label: 'Moderate intelligence required' },
    { value: 0.6, label: 'High intelligence required' },
    { value: 0.8, label: 'Extremely high intelligence required' },
    { value: 1, label: 'Genius-level intelligence required' },
];
const populationPercent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });
const eventOffsetUnits = [
    { unit: 'year', seconds: 365 * 86400 },
    { unit: 'month', seconds: 30 * 86400, description: '1 month equals 30 days.' },
    { unit: 'day', seconds: 86400 },
    { unit: 'hour', seconds: 3600 },
    { unit: 'minute', seconds: 60 },
    { unit: 'second', seconds: 1 },
];
const eventOffsetOptions = [...eventOffsetUnits].reverse();

/** @param {number} intelligence */
function intelligenceLevel(intelligence) {
    for (let index = intelligenceLevels.length - 1; index > 0; index--) {
        if (intelligence >= intelligenceLevels[index].value) return intelligenceLevels[index];
    }
    return intelligenceLevels[0];
}

/** @param {number} offset */
function formatEventOffset(offset) {
    if (offset === 0) return 'At simulation start';
    let remaining = Math.abs(offset);
    const duration = [];
    for (const { unit, seconds } of eventOffsetUnits) {
        const amount = Math.floor(remaining / seconds);
        if (amount) duration.push(`${amount} ${unit}${amount === 1 ? '' : 's'}`);
        remaining %= seconds;
    }
    return duration.join(', ') + ' before simulation start';
}

/** @param {string} date @param {string} clock */
function eventDateTimestamp(date, clock) {
    const [year, month, day] = date.split('-').map(Number);
    const midnight = new Date(0).setUTCFullYear(year, month - 1, day);
    return clock ? midnight + Date.parse(`1970-01-01T${clock}Z`) : midnight;
}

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
    const details = document.createElement('footer');
    const population = document.createElement('div');
    population.textContent = populationPercent.format(1 - memory.rareness) + (memory.memoryType === 'event'
        ? ' of characters experienced this'
        : ' of people know this');
    details.append(population);
    if (memory.memoryType === 'belief') {
        const intelligence = document.createElement('div');
        intelligence.textContent = intelligenceLevel(memory.intelligence).label;
        details.append(intelligence);
    } else if (memory.happenedTime || memory.relativeHappenedTime !== undefined) {
        const time = document.createElement('div');
        time.textContent = memory.happenedTime
            ? new Date(memory.happenedTime.time).toISOString().replace(/T00:00:00\.000Z$/, '')
                .replace('T', ' ').replace(/(?:\.000)?Z$/, '')
            : formatEventOffset(memory.relativeHappenedTime ?? 0);
        details.append(time);
    }
    if (memory.memoryType === 'event' && memory.involvedCharacters.length) {
        const characters = document.createElement('div');
        characters.textContent = 'Characters · ' + memory.involvedCharacters.join(', ');
        details.append(characters);
    }
    if (place) {
        const location = document.createElement('div');
        location.textContent = 'Location · ' + place;
        details.append(location);
    }
    card.append(details);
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
        const isEvent = memoryType === 'event';
        const defaultRareness = isEvent ? 1 : 0;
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
                <app-overlay-input id="population" label="${isEvent ? '% of characters that experienced this' : 'People who know this'}"
                    aria-key="r" input-type="number" input-is-percentage="true"
                    input-default-value="${1 - (memory?.rareness ?? defaultRareness)}"
                    input-number-min="0" input-number-max="100" input-number-step="any"></app-overlay-input>
                ${isEvent ? `
                    <p id="anonymity-note" role="status" hidden>Make sure your memory is anonymous and doesn't include character details nor their &lt;id:name&gt;</p>
                    <app-overlay-input label="Involved characters" aria-key="i" input-placeholder="Comma-separated IDs"></app-overlay-input>
                    <app-overlay-input label="Location ID" aria-key="l" input-placeholder="Optional"></app-overlay-input>
                    <app-overlay-input label="Location slot ID" aria-key="s" input-placeholder="Optional"></app-overlay-input>
                    <app-overlay-input label="Location name" aria-key="n" input-placeholder="Optional"></app-overlay-input>
                    <app-overlay-input id="happened-time" label="Event date" aria-key="d"
                        input-type="date"></app-overlay-input>
                    <app-overlay-input id="happened-clock" label="Event time" aria-key="u"
                        input-type="time"></app-overlay-input>
                    <app-overlay-input id="relative-happened-time" label="Time before simulation start" aria-key="h"
                        input-placeholder="Whole number, e.g. 2"></app-overlay-input>
                    <app-overlay-select id="relative-happened-time-unit" label="Offset unit" input-default-value="1"
                        input-options='${JSON.stringify(eventOffsetOptions.map(unit => String(unit.seconds)))}'
                        input-options-labels='${JSON.stringify(eventOffsetOptions.map(({ unit }) => unit[0].toUpperCase() + unit.slice(1) + 's'))}'
                        input-options-descriptions='${JSON.stringify(eventOffsetOptions.map(unit => unit.description ?? ''))}'></app-overlay-select>
                    <p>Set an event date or a relative offset, or leave both blank.</p>
                ` : `
                    <app-overlay-select id="intelligence" label="Intelligence required"
                        input-default-value="${intelligenceLevel(memory?.intelligence ?? 0).value}"
                        input-options='${JSON.stringify(intelligenceLevels.map(level => String(level.value)))}'
                        input-options-labels='${JSON.stringify(intelligenceLevels.map(level => level.label))}'></app-overlay-select>
                `}
            </div>
            <div role="alert" style="color:#ff9797"></div>`;
        const [content, concepts, tags, characters, location, slot, name] =
            /** @type {NodeListOf<HTMLElement & {getValue(): string}>} */ (dialog.querySelectorAll('app-overlay-input:not([id])'));
        const population = /** @type {HTMLElement & {getValue(): number}} */ (dialog.querySelector('#population'));
        const anonymityNote = /** @type {HTMLElement | null} */ (dialog.querySelector('#anonymity-note'));
        const updateAnonymityNote = () => {
            if (anonymityNote) anonymityNote.hidden = population.getValue() === 0;
        };
        population.addEventListener('input', updateAnonymityNote);
        const intelligence = /** @type {(HTMLElement & {getValue(): string}) | null} */ (dialog.querySelector('#intelligence'));
        const dateInput = /** @type {(HTMLElement & {getValue(): string}) | null} */ (dialog.querySelector('#happened-time'));
        const clockInput = /** @type {(HTMLElement & {getValue(): string}) | null} */ (dialog.querySelector('#happened-clock'));
        const offsetInput = /** @type {(HTMLElement & {getValue(): string}) | null} */ (dialog.querySelector('#relative-happened-time'));
        const unitInput = /** @type {(HTMLElement & {getValue(): string}) | null} */ (dialog.querySelector('#relative-happened-time-unit'));
        if (memory?.happenedTime) {
            const [date, clock] = new Date(memory.happenedTime.time).toISOString().slice(0, -1).split('T');
            dateInput?.setAttribute('input-default-value', date.replace(/^\+/, ''));
            if (clock !== '00:00:00.000') clockInput?.setAttribute('input-default-value', clock);
        }
        if (memory?.relativeHappenedTime !== undefined) {
            const offset = memory.relativeHappenedTime;
            const unit = offset === 0 ? 1 : eventOffsetUnits.find(unit => offset % unit.seconds === 0)?.seconds ?? 1;
            offsetInput?.setAttribute('input-default-value', String(Math.abs(offset) / unit));
            unitInput?.setAttribute('input-default-value', String(unit));
        }
        const inputs = { content, conceptTags: concepts, tags, involvedCharacters: characters,
            locationId: location, locationSlotId: slot, locationName: name };
        const keys = /** @type {(keyof typeof inputs)[]} */ (Object.keys(inputs));
        for (const key of keys) {
            const value = memory?.[key];
            inputs[key]?.setAttribute('input-default-value', Array.isArray(value) ? value.join(', ') : value ?? '');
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
            const populationFraction = population.getValue();
            if (!Number.isFinite(populationFraction) || populationFraction < 0 || populationFraction > 1) {
                warning.textContent = 'Enter a percentage from 0% to 100%.';
                warning.scrollIntoView({ block: 'nearest' });
                return;
            }
            const intelligenceValue = intelligence?.getValue();
            const date = dateInput?.getValue() ?? '';
            const clock = clockInput?.getValue() ?? '';
            const offset = offsetInput?.getValue().trim() ?? '';
            let timestamp = memory?.happenedTime?.time;
            if (date !== initialDate || clock !== initialClock || (!date && offset)) {
                timestamp = date ? eventDateTimestamp(date, clock) : undefined;
            }
            const elapsedSeconds = offset ? Number(offset) * Number(unitInput?.getValue() ?? 1) : undefined;
            if (date && offset) {
                warning.textContent = 'Choose either an event date or a relative offset.';
            } else if (clock && !date) {
                warning.textContent = 'Choose an event date for the time.';
            } else if (timestamp !== undefined && !Number.isFinite(new Date(timestamp).getTime())) {
                warning.textContent = 'Enter a valid event date and time.';
            } else if (elapsedSeconds !== undefined &&
                (!/^\d+$/.test(offset) || !Number.isSafeInteger(elapsedSeconds))) {
                warning.textContent = 'Enter zero or a positive whole number for the offset.';
            } else {
                warning.textContent = '';
            }
            if (warning.textContent) {
                warning.scrollIntoView({ block: 'nearest' });
                return;
            }
            const happenedTime = timestamp === undefined ? undefined : millisecondsToTime(timestamp);
            const relativeHappenedTime = elapsedSeconds ? -elapsedSeconds : elapsedSeconds;
            dialog.inert = true;
            this.setBusy(true);
            try {
                await this.transaction(async () => {
                    const fields = {
                        memoryType,
                        content: content.getValue().trim(),
                        conceptTags: list(concepts.getValue()),
                        tags: list(tags.getValue()),
                        involvedCharacters: list(characters?.getValue() ?? ''),
                        locationId: location?.getValue().trim() || undefined,
                        locationSlotId: slot?.getValue().trim() || undefined,
                        locationName: name?.getValue().trim() || undefined,
                        rareness: 1 - populationFraction,
                        intelligence: Number(intelligenceValue ?? 0),
                        happenedTime,
                        relativeHappenedTime,
                    };
                    if (memory) {
                        // Preserve untouched values, including whitespace and commas in imported memories.
                        const changed = keys.filter(key => inputs[key]?.getValue() !== initial[key]);
                        /** @type {Partial<Omit<DECollectiveMemory, 'memoryId'>>} */
                        const changes = Object.fromEntries(changed.map(key => [key, fields[key]]));
                        if (populationFraction !== initialPopulationFraction) changes.rareness = fields.rareness;
                        if (isEvent || intelligenceValue !== initialIntelligence) changes.intelligence = fields.intelligence;
                        if (isEvent) {
                            if (timestamp !== memory.happenedTime?.time) changes.happenedTime = happenedTime;
                            if (relativeHappenedTime !== memory.relativeHappenedTime) changes.relativeHappenedTime = relativeHappenedTime;
                        }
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
        updateAnonymityNote();
        const initial = Object.fromEntries(keys.map(key => [key, inputs[key]?.getValue()]));
        const initialPopulationFraction = population.getValue();
        const initialIntelligence = intelligence?.getValue();
        const initialDate = dateInput?.getValue() ?? '';
        const initialClock = clockInput?.getValue() ?? '';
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
