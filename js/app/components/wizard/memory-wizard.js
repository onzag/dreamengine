import { getRawDatabaseController } from '../../../worker-sandbox/database-controller.js';
import { SQLiteBridge } from '../../../engine/data-management/sqlite-bridge.js';
import { gregorianClockSystem } from '../../../engine/util/gregorian.js';
import { dateFromSeconds, millisecondsToTime } from '../../../engine/util/time.js';
import { playCancelSound, playConfirmSound, playHoverSound, stopAllAmbiencesAndStartNewOne } from '../../sound.js';

const gregorian = gregorianClockSystem();
const pageSize = 20;
const memoryTypes = /** @type {const} */ (['belief', 'species-belief', 'event', 'biography', 'recap', 'species-contact', 'item-contact']);
const memoryLabels = {
    belief: 'Knowledge and Beliefs',
    'species-belief': 'Species beliefs',
    event: 'Events',
    biography: 'Biographies',
    recap: 'Recaps',
    'species-contact': 'Species contacts',
    'item-contact': 'Item contacts',
};
const memoryPurposes = {
    belief: '',
    'species-belief': 'Record what characters believe about other characters’ species. Include the exact species name in Concepts.',
    event: 'Events describe what a character experienced in the world at a given time.',
    biography: 'A biography describes a character’s origins or backstory. Characters can share a biography. As the story progresses, updates can branch it into individual histories.',
    recap: 'A recap describes a specific memory of the past held by a character or group of characters.',
    'species-contact': 'Record how many times characters encountered a species and where they saw it.',
    'item-contact': 'Record how many times characters encountered an item and where they saw it.',
};
const populationLabels = {
    belief: 'People who know this',
    'species-belief': 'People who know this',
    event: '% of characters experienced this',
    biography: '% of characters receive this biography',
    recap: '% of characters receive this recap',
    'species-contact': '% of characters experienced these encounters',
    'item-contact': '% of characters experienced these encounters',
};
const timingOptions = [
    { value: 'calendar', label: 'Calendar date' },
    { value: 'seconds', label: 'Absolute Unix seconds' },
    { value: 'relative', label: 'Before simulation start' },
    { value: 'none', label: 'Unspecified' },
];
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
    { unit: 'year', seconds: 365n * 86400n },
    { unit: 'month', seconds: 30n * 86400n },
    { unit: 'day', seconds: 86400n },
    { unit: 'hour', seconds: 3600n },
    { unit: 'minute', seconds: 60n },
    { unit: 'second', seconds: 1n },
];
const eventOffsetOptions = [...eventOffsetUnits].reverse();

/** @param {DECollectiveMemory['memoryType']} type */
function isBelief(type) {
    return type === 'belief' || type === 'species-belief';
}

/** @param {number} intelligence */
function intelligenceLevel(intelligence) {
    for (let index = intelligenceLevels.length - 1; index > 0; index--) {
        if (intelligence >= intelligenceLevels[index].value) return intelligenceLevels[index];
    }
    return intelligenceLevels[0];
}

/** @param {bigint} offset */
function formatEventOffset(offset) {
    if (offset === 0n) return 'At simulation start';
    return gregorian.formatDuration(-offset) + ' before simulation start';
}

/** @param {string} date @param {string} clock */
function eventDateTimestamp(date, clock) {
    const [year, month, day] = date.split('-').map(Number);
    const midnight = new Date(0).setUTCFullYear(year, month - 1, day);
    const milliseconds = clock ? midnight + Date.parse(`1970-01-01T${clock}Z`) : midnight;
    return Number.isFinite(new Date(milliseconds).getTime()) ? millisecondsToTime(milliseconds).time : undefined;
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
    const content = memory.memoryType === 'species-contact' || memory.memoryType === 'item-contact' ? 'Encounters · ' + memory.content : memory.content;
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
    const coverage = populationPercent.format(1 - memory.rareness);
    population.textContent = isBelief(memory.memoryType) ? coverage + ' of people know this'
        : populationLabels[memory.memoryType].replace('%', coverage);
    details.append(population);
    if (memory.memoryType !== 'event' && memory.intelligence !== undefined) {
        const intelligence = document.createElement('div');
        intelligence.textContent = intelligenceLevel(memory.intelligence).label;
        details.append(intelligence);
    }
    if (memory.happenedTime || memory.relativeHappenedTime !== undefined) {
        const time = document.createElement('div');
        if (memory.happenedTime) {
            const seconds = memory.happenedTime.time;
            time.textContent = seconds % BigInt(gregorian.dayLengthInSeconds) === 0n
                ? gregorian.formatDate(seconds, {})
                : gregorian.formatDateTime(seconds, { clockType: 'precise' });
        } else {
            time.textContent = formatEventOffset(memory.relativeHappenedTime ?? 0n);
        }
        details.append(time);
    }
    if (memory.involvedCharacters.length) {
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
                    <app-overlay-tabs current="0" sections='${JSON.stringify(memoryTypes.map(type => memoryLabels[type]))}'></app-overlay-tabs>
                    <div id="purpose" hidden></div>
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
            this.type = memoryTypes[/** @type {CustomEvent} */ (event).detail.newIndex];
            const purpose = this.element('purpose');
            purpose.hidden = !memoryPurposes[this.type];
            purpose.textContent = memoryPurposes[this.type];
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
                    `No ${this.type === 'belief' ? 'beliefs' : memoryLabels[this.type].toLowerCase()} in this block yet.`;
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
        const isRecap = memoryType === 'recap';
        const isItemContact = memoryType === 'item-contact';
        const isContact = memoryType === 'species-contact' || isItemContact;
        const hasTiming = isEvent || isRecap || isContact;
        const timingLabel = isRecap ? 'Recap' : isContact ? 'Encounter' : 'Event';
        const timeChoices = timingOptions.filter(option => !isRecap || option.value !== 'none');
        const defaultRareness = isEvent || isContact ? 1 : 0;
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', (memory ? 'Edit ' : 'New ') + memoryType.replace('-', ' '));
        dialog.setAttribute('confirmation', 'true');
        dialog.setAttribute('confirm-text', memory ? 'Save' : 'Create');
        dialog.setAttribute('cancel-text', 'Cancel');
        dialog.innerHTML = `
            <div style="width:min(72vh, 58vw)">
                ${isContact ? `
                    <app-overlay-input id="concepts" label="${isItemContact ? 'Item name' : 'Species'}" aria-key="o" input-placeholder="${isItemContact ? 'Exact item name' : 'One species'}"></app-overlay-input>
                    <app-overlay-input label="Encounter count" aria-key="m" input-placeholder="Blank or invalid numbers count as 1"></app-overlay-input>
                ` : '<app-overlay-input label="Content" aria-key="m" multiline="true" input-placeholder="Write the memory here. Use {{char}} to refer to the character who receives it."></app-overlay-input>'}
                ${isBelief(memoryType) ? '<app-overlay-input id="concepts" label="Concepts" aria-key="o" input-placeholder="Comma-separated titles"></app-overlay-input>' : ''}
                <app-overlay-input label="Tags" aria-key="t" input-placeholder="Comma-separated tags"></app-overlay-input>
                <app-overlay-input id="population" label="${populationLabels[memoryType]}"
                    aria-key="r" input-type="number" input-is-percentage="true"
                    input-default-value="${1 - (memory?.rareness ?? defaultRareness)}"
                    input-number-min="0" input-number-max="100" input-number-step="any"></app-overlay-input>
                ${isEvent || isContact ? `
                    <p id="anonymity-note" role="status" hidden>Make sure your memory is anonymous and doesn't include character details nor their &lt;id:name&gt;</p>
                    <app-overlay-input label="Involved characters" aria-key="i" input-placeholder="Comma-separated IDs"></app-overlay-input>
                    <app-overlay-input label="Location ID" aria-key="l" input-placeholder="Optional"></app-overlay-input>
                    <app-overlay-input label="Location slot ID" aria-key="s" input-placeholder="Optional"></app-overlay-input>
                    <app-overlay-input label="Location name" aria-key="n" input-placeholder="Optional"></app-overlay-input>
                ` : ''}
                ${hasTiming ? `
                    <app-overlay-select id="event-timing" label="${timingLabel} timing"
                        input-options='${JSON.stringify(timeChoices.map(option => option.value))}'
                        input-options-labels='${JSON.stringify(timeChoices.map(option => option.label))}'></app-overlay-select>
                    <div data-timing="calendar">
                        <app-overlay-input id="happened-time" label="${timingLabel} date" aria-key="d"
                            input-type="date"></app-overlay-input>
                        <app-overlay-input id="happened-clock" label="${timingLabel} time" aria-key="u"
                            input-type="time"></app-overlay-input>
                    </div>
                    <div data-timing="seconds" hidden>
                        <app-overlay-input id="event-seconds" label="Unix seconds" aria-key="u"
                            input-placeholder="e.g. -435500000000000000"></app-overlay-input>
                        <p>Zero is January 1, 1970 at midnight UTC. Enter negative seconds for earlier dates.</p>
                    </div>
                    <div data-timing="relative" hidden>
                        <app-overlay-input id="relative-happened-time" label="Time before simulation start" aria-key="h"
                            input-placeholder="Whole number, e.g. 2"></app-overlay-input>
                        <app-overlay-select id="relative-happened-time-unit" label="Offset unit" input-default-value="1"
                            input-options='${JSON.stringify(eventOffsetOptions.map(unit => String(unit.seconds)))}'
                            input-options-labels='${JSON.stringify(eventOffsetOptions.map(({ unit }) => unit[0].toUpperCase() + unit.slice(1) + 's'))}'></app-overlay-select>
                        <p>Only seconds are standardized across worlds. Minutes, hours and days use Earth time
                            (60 seconds per minute, 60 minutes per hour, 24 hours per day). Months use 30 Earth days and years use 365.</p>
                    </div>
                ` : ''}
                ${isEvent || isContact ? '' : `
                    <app-overlay-select id="intelligence" label="Intelligence required"
                        input-default-value="${intelligenceLevel(memory?.intelligence ?? 0).value}"
                        input-options='${JSON.stringify(intelligenceLevels.map(level => String(level.value)))}'
                        input-options-labels='${JSON.stringify(intelligenceLevels.map(level => level.label))}'></app-overlay-select>
                `}
            </div>
            <div role="alert" style="color:#ff9797"></div>`;
        const concepts = /** @type {(HTMLElement & {getValue(): string}) | null} */ (dialog.querySelector('#concepts'));
        const [content, tags, characters, location, slot, name] =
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
        const timing = /** @type {(HTMLElement & {getValue(): string}) | null} */ (dialog.querySelector('#event-timing'));
        const secondsInput = /** @type {(HTMLElement & {getValue(): string}) | null} */ (dialog.querySelector('#event-seconds'));
        const showTiming = () => {
            for (const group of dialog.querySelectorAll('div[data-timing]')) {
                group.toggleAttribute('hidden', group.getAttribute('data-timing') !== timing?.getValue());
            }
        };
        timing?.addEventListener('input', showTiming);
        const eventDate = memory?.happenedTime && dateFromSeconds(memory.happenedTime.time);
        if (memory?.happenedTime) {
            secondsInput?.setAttribute('input-default-value', String(memory.happenedTime.time));
        }
        // Native date inputs only support positive calendar years.
        if (eventDate && eventDate.getUTCFullYear() > 0) {
            const [date, clock] = eventDate.toISOString().slice(0, -5).split('T');
            dateInput?.setAttribute('input-default-value', date.replace(/^\+/, ''));
            if (clock !== '00:00:00') clockInput?.setAttribute('input-default-value', clock);
        } else if (eventDate) {
            timing?.setAttribute('input-default-value', 'seconds');
        } else if (memory?.relativeHappenedTime !== undefined) {
            timing?.setAttribute('input-default-value', 'relative');
        } else if (memory && !isRecap) {
            timing?.setAttribute('input-default-value', 'none');
        }
        if (memory?.relativeHappenedTime !== undefined) {
            const offset = memory.relativeHappenedTime;
            const unit = offset === 0n || !Number.isFinite(dateFromSeconds(offset).getTime())
                ? 1n : eventOffsetUnits.find(unit => offset % unit.seconds === 0n)?.seconds ?? 1n;
            offsetInput?.setAttribute('input-default-value', String(-offset / unit));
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
            if (isContact && !concepts?.getValue().trim()) {
                warning.textContent = isItemContact ? 'Enter the item name.' : 'Enter the species encountered.';
                warning.scrollIntoView({ block: 'nearest' });
                return;
            }
            if (!isContact && !content.getValue().trim()) {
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
            const mode = timing?.getValue();
            const date = mode === 'calendar' ? dateInput?.getValue() : '';
            const clock = mode === 'calendar' ? clockInput?.getValue() ?? '' : '';
            const seconds = mode === 'seconds' ? secondsInput?.getValue().trim() ?? '' : '';
            const offset = mode === 'relative' ? offsetInput?.getValue().trim() ?? '' : '';
            let timestamp = date ? eventDateTimestamp(date, clock) : undefined;
            if (/^[+-]?\d+$/.test(seconds)) timestamp = BigInt(seconds);
            const elapsedSeconds = /^\d+$/.test(offset) ? BigInt(offset) * BigInt(unitInput?.getValue() ?? 1) : undefined;
            if (mode === 'seconds' && (timestamp === undefined || BigInt.asIntN(64, timestamp) !== timestamp)) {
                warning.textContent = 'Enter whole Unix seconds from -9223372036854775808 to 9223372036854775807.';
            } else if (clock && !date) {
                warning.textContent = 'Choose a date for the time.';
            } else if (date && timestamp === undefined) {
                warning.textContent = 'Enter a valid date and time.';
            } else if (mode === 'relative' && (elapsedSeconds === undefined || elapsedSeconds > 2n ** 63n)) {
                warning.textContent = 'Enter a whole number from 0 to 9223372036854775808 seconds, or its equivalent.';
            } else if (isRecap && timestamp === undefined && elapsedSeconds === undefined) {
                warning.textContent = 'Choose a date, Unix seconds or a relative offset for the recap.';
            } else {
                warning.textContent = '';
            }
            if (warning.textContent) {
                warning.scrollIntoView({ block: 'nearest' });
                return;
            }
            const happenedTime = timestamp === undefined ? undefined : { time: timestamp };
            const relativeHappenedTime = elapsedSeconds ? -elapsedSeconds : elapsedSeconds;
            dialog.inert = true;
            this.setBusy(true);
            try {
                await this.transaction(async () => {
                    const fields = {
                        content: content.getValue().trim(),
                        conceptTags: isContact ? [concepts?.getValue().trim() ?? ''] : list(concepts?.getValue() ?? ''),
                        tags: list(tags.getValue()),
                        involvedCharacters: list(characters?.getValue() ?? ''),
                        locationId: location?.getValue().trim() || undefined,
                        locationSlotId: slot?.getValue().trim() || undefined,
                        locationName: name?.getValue().trim() || undefined,
                        rareness: 1 - populationFraction,
                        happenedTime,
                        relativeHappenedTime,
                    };
                    if (memory) {
                        // Preserve untouched values, including whitespace and commas in imported memories.
                        const changed = keys.filter(key => inputs[key]?.getValue() !== initial[key]);
                        /** @type {Partial<Omit<DECollectiveMemory, 'memoryId'>>} */
                        const changes = Object.fromEntries(changed.map(key => [key, fields[key]]));
                        if (populationFraction !== initialPopulationFraction) changes.rareness = fields.rareness;
                        if (isEvent || intelligenceValue !== initialIntelligence) changes.intelligence = Number(intelligenceValue ?? 0);
                        if (hasTiming) {
                            if (timestamp !== memory.happenedTime?.time) changes.happenedTime = happenedTime;
                            if (relativeHappenedTime !== memory.relativeHappenedTime) changes.relativeHappenedTime = relativeHappenedTime;
                        }
                        await this.bridge.updateCollectiveMemory(memory.memoryId, changes, { noEmbedding: true });
                    } else {
                        await this.bridge.createCollectiveMemory(isContact
                            ? { ...fields, memoryType, conceptTags: [fields.conceptTags[0]] }
                            : { ...fields, memoryType, intelligence: Number(intelligenceValue ?? 0) }, { noEmbedding: true });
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
        showTiming();
        updateAnonymityNote();
        const initial = Object.fromEntries(keys.map(key => [key, inputs[key]?.getValue()]));
        const initialPopulationFraction = population.getValue();
        const initialIntelligence = intelligence?.getValue();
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
