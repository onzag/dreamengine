/** Split paths only for presentation. The full path identifies a script or block.
 * @param {string} path
 */
export function folderOf(path) {
    const slash = path.lastIndexOf('/');
    return slash < 0 ? '' : path.slice(0, slash);
}

/** @param {string} path */
export function nameOf(path) {
    return path.slice(path.lastIndexOf('/') + 1);
}

/** Validate the folder separately so a blank field creates a file at the root.
 * @param {string} folder @param {string} name @param {'script' | 'block'} [kind]
 */
export function sourcePath(folder, name, kind = 'script') {
    folder = folder.trim().replace(/\\/g, '/').replace(/([^/])\/$/, '$1');
    name = name.trim();
    const parts = folder ? [...folder.split('/'), name] : [name];
    if (!name) throw new Error('Enter a file name.');
    if (parts[0].startsWith('@')) throw new Error('The @ prefix is reserved for bundled scripts.');
    if (parts.some(part => !part || /[\\/:*?"<>|\x00-\x1f]|[. ]$/.test(part) || /^(node_modules|\.git)$/i.test(part))) {
        throw new Error('Use a relative folder path and a file name without slashes.');
    }
    if (kind === 'script' ? name.endsWith('.js') : /\.(gz|memoryblock\.json)$/.test(name)) {
        throw new Error('Enter the name without its file extension.');
    }
    return parts.join('/');
}

/**
 * Resolve a sibling of the script, including scripts at either root.
 * The @ marker belongs to the system path and isn't a directory name.
 * @param {string} path Extensionless script path.
 * @param {string} [filename] Defaults to the shared character or world image.
 */
export function scriptAsset(path, filename = 'image') {
    const system = path.startsWith('@');
    const folder = folderOf(system ? path.slice(1) : path);
    return (system ? '@' : 'sources/') + (folder ? folder + '/' : '') + filename;
}

/** Convert an asset path to a URL only when displaying it. Uploads and
 * metadata retain the original filename, including spaces, # and %.
 * @param {string} path
 */
export function assetUrl(path) {
    if (!path || /^(https?:|blob:|data:|\.\/)/.test(path)) return path;
    const bundled = path.startsWith('@');
    const base = bundled ? window.DREAMENGINE_SYSTEM_FOLDER : window.DREAMENGINE_HOME;
    const relative = bundled ? path.slice(1) : path;
    return base + '/' + relative.split('/').map(encodeURIComponent).join('/');
}
