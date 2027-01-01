import { playCancelSound, playConfirmSound, playHoverSound } from '../../sound.js';
import { assetFolder, folderOf, nameOf } from '../source-paths.js';
import { createFile } from './create-file.js';
import '../world-image.js';
import '../profile-image.js';

const icons = {
    folder: '<path d="M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/><path d="M2 10h20"/>',
    script: '<path d="M5 2h9l5 5v15H5z M14 2v6h5 M9 12l-2 2 2 2 M15 12l2 2-2 2"/>',
    block: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0"/>',
};

/** @typedef {{path: string, label: string}} Entry */

/**
 * Each view receives a flat list of paths. Only build the immediate children
 * of the visible folder. A file and a folder can share a name (a.js and a/b.js).
 * @param {Entry[]} entries @param {string} folder
 */
export function childrenOf(entries, folder) {
    const prefix = folder ? folder + '/' : '';
    const folders = new Map();
    const files = [];
    for (const entry of entries) {
        if (!entry.path.startsWith(prefix)) continue;
        const rest = entry.path.slice(prefix.length);
        const slash = rest.indexOf('/');
        if (slash < 0) files.push(entry);
        else {
            const path = prefix + rest.slice(0, slash);
            folders.set(path, (folders.get(path) || 0) + 1);
        }
    }
    const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
    return [
        ...[...folders.keys()].sort(compare).map(path => ({
            path, folder: true, label: folders.get(path) + (folders.get(path) === 1 ? ' file' : ' files'),
        })),
        ...files.sort((a, b) => compare(a.path, b.path)).map(file => ({ ...file, folder: false })),
    ];
}

export class Explorer extends HTMLElement {
    root = this.attachShadow({ mode: 'open' });
    folder = '';
    version = 0;
    /** @type {Entry[]} */
    entries = [];
    refresh = () => this.reload();

    /** @param {string} kind */
    constructor(kind) {
        super();
        this.kind = kind;
        this.storageKey = 'last' + kind + 'Folder';
    }

    connectedCallback() {
        this.folder = localStorage.getItem(this.storageKey) || '';
        this.root.innerHTML = `
            <style>
                :host { display:block; font-size:clamp(15px,2.2vh,24px); color:#ddd }
                header,nav { display:flex; align-items:center; flex-wrap:wrap; gap:.5em }
                header { justify-content:space-between; margin-bottom:1em }
                h2 { margin:0; font-size:1.55em }
                nav { margin-bottom:1em; color:#aaa; gap:.35em }
                button { font:inherit; color:inherit; background:none; border:none; cursor:pointer; padding:.3em }
                button:hover,button:focus-visible { color:#ff8585 }
                button:focus-visible { outline:2px solid currentColor; outline-offset:2px }
                nav button { max-width:100%; overflow-wrap:anywhere }
                [aria-current] { color:white; font-weight:bold }
                .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(10em,100%),1fr)); gap:.8em }
                .item { display:flex; flex-direction:column; align-items:center; gap:.4em; padding:1em .5em;
                    background:#ffffff06; border:1px solid #ffffff1f; border-radius:.6em; overflow-wrap:anywhere }
                .item:hover,.item:focus-visible { background:#ff858510; border-color:currentColor }
                svg,app-world-image,app-profile-image { height:4.5em; width:4.5em; pointer-events:none; margin-bottom:.3em }
                svg { stroke:currentColor; stroke-width:1.3; fill:none; stroke-linejoin:round; stroke-linecap:round }
                small { font-size:.78em; opacity:.75 }
                [role=status] { color:#bbb }
            </style>
            <header><h2>${this.kind}s</h2></header>
            <nav aria-label="Folder path"></nav>
            <div role="status"></div><div class="grid"></div>`;
        if (this.getAttribute('no-new-button') !== 'true') {
            const button = document.createElement('app-overlay-button');
            button.setAttribute('aria-key', 'n');
            // The creation dialog plays its own opening sound.
            button.setAttribute('play-sound-on-click', 'false');
            button.textContent = 'New ' + this.kind;
            button.addEventListener('button-click', async () => {
                const path = await createFile(this.kind, this.folder);
                if (!path || !this.isConnected) return;
                this.folder = folderOf(path);
                await this.reload();
                this.open(path);
            });
            this.root.querySelector('header')?.append(button);
        }
        window.addEventListener('scripts-updated', this.refresh);
        this.reload();
    }

    disconnectedCallback() {
        window.removeEventListener('scripts-updated', this.refresh);
        this.version++;
    }

    async loadEntries() {
        const [paths, previews] = await Promise.all([
            window.API.listScriptFiles(), window.ENGINE_WORKER_CLIENT.jsEngineGetInfoMap(),
        ]);
        // Keep scripts with broken imports accessible for editing.
        return paths.filter(path => {
            const type = previews[path]?.type;
            if (this.kind === 'Character') return type === 'characters';
            if (this.kind === 'World') return type === 'world';
            return type !== 'characters' && type !== 'world';
        }).map(path => ({ path, label: previews[path]?.type || 'Preview unavailable' }));
    }

    async reload() {
        const version = ++this.version;
        try {
            const entries = await this.loadEntries();
            if (version !== this.version) return;
            this.entries = entries;
            // A move or deletion may have removed the last file in this folder.
            while (this.folder && !entries.some(entry => entry.path.startsWith(this.folder + '/'))) {
                this.folder = folderOf(this.folder);
            }
            this.render();
        } catch (error) {
            const status = this.root.querySelector('[role=status]');
            if (status && version === this.version) status.textContent = String(error);
        }
    }

    /** @param {string} path */
    open(path) {
        const kind = this.kind.toLowerCase();
        if (this.getAttribute('widget-mode')) {
            this.dispatchEvent(new CustomEvent(kind + '-selected', { detail: { path }, bubbles: true, composed: true }));
            return;
        }
        const overlay = document.createElement('app-' + kind);
        overlay.setAttribute(kind + '-path', path);
        overlay.addEventListener('close', event => {
            const destination = /** @type {CustomEvent} */ (event).detail?.newPath;
            if (destination) this.folder = folderOf(destination);
            overlay.remove();
            this.reload();
        }, { once: true });
        document.body.append(overlay);
    }

    /** @param {string} folder */
    navigate(folder) {
        if (folder === this.folder) return;
        if (folder.length < this.folder.length) playCancelSound();
        else playConfirmSound();
        this.folder = folder;
        this.render();
        const current = this.root.querySelector('nav button[aria-current]');
        if (current instanceof HTMLButtonElement) current.focus();
    }

    render() {
        localStorage.setItem(this.storageKey, this.folder);
        const nav = this.root.querySelector('nav');
        const grid = this.root.querySelector('.grid');
        const status = this.root.querySelector('[role=status]');
        if (!nav || !grid || !status) return;
        nav.replaceChildren();
        grid.replaceChildren();
        const parts = this.folder ? this.folder.split('/') : [];
        ['Root', ...parts].forEach((label, index) => {
            const path = parts.slice(0, index).join('/');
            const button = document.createElement('button');
            button.textContent = label;
            if (path === this.folder) button.setAttribute('aria-current', 'location');
            if (index) nav.append(' / ');
            button.onclick = () => this.navigate(path);
            nav.append(button);
        });
        const items = childrenOf(this.entries, this.folder);
        status.textContent = items.length ? '' : 'No ' + this.kind.toLowerCase() + 's here yet.';
        for (const item of items) {
            const button = document.createElement('button');
            button.className = 'item';
            button.title = item.path;
            button.dataset.deAriaKey = 'e';
            const image = !item.folder && (this.kind === 'Character' || this.kind === 'World');
            if (image) {
                const world = this.kind === 'World';
                const thumbnail = document.createElement(world ? 'app-world-image' : 'app-profile-image');
                thumbnail.setAttribute('image-url', assetFolder(item.path) + (world ? '/image' : '/profile'));
                thumbnail.setAttribute('aria-hidden', 'true');
                thumbnail.inert = true;
                button.append(thumbnail);
            } else {
                const icon = item.folder ? icons.folder : this.kind === 'Memory Block' ? icons.block : icons.script;
                button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + icon + '</svg>';
            }
            const name = document.createElement('span');
            name.textContent = nameOf(item.path).replace(/^@/, '');
            const detail = document.createElement('small');
            detail.textContent = [item.path.startsWith('@') ? 'System' : '', item.folder ? 'Folder' : '', item.label].filter(Boolean).join(' \u00b7 ');
            button.append(name, detail);
            button.onmouseenter = () => playHoverSound();
            button.onclick = () => {
                if (item.folder) this.navigate(item.path);
                else {
                    playConfirmSound();
                    this.open(item.path);
                }
            };
            grid.append(button);
        }
    }
}
