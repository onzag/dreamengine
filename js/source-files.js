/**
 * @file
 * Electron and the web server share two path conventions for the same file.
 * For example, a script at ~/.dreamengine/sources/station/worlds/moon.js uses
 * - `station/worlds/moon` for script operations and change notifications
 * - `sources/station/worlds/moon.js` for uploads and general file deletion
 *
 * Both APIs use forward slashes, including on Windows.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaults = fileURLToPath(new URL('./default-scripts/', import.meta.url));

/** Keep Git internals and installed dependencies out of discovery and writes.
 * @param {string} segment
 */
function excluded(segment) {
    return ['.git', 'node_modules'].includes(segment.toLowerCase());
}

/**
 * Resolve a path for a read or a write. New files can have missing parents,
 * so check each existing component for symlinks and Windows junctions.
 * @param {string} root Absolute path to the sources or saves directory.
 * @param {string} relative Root-relative path including the file extension.
 * @returns {string} Native filesystem path.
 */
export function resolveFile(root, relative) {
    if (typeof relative !== 'string') throw new Error('Invalid path');
    let current = root;
    for (const part of relative.split('/')) {
        // Reject empty segments, Windows drive prefixes and ambiguous names.
        // The trailing-dot check also rejects the "." and ".." segments.
        if (!part || excluded(part) || /[\\:\0]|[. ]$/.test(part)) {
            throw new Error('Invalid path');
        }
        current = path.join(current, part);
        if (fs.lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) {
            throw new Error('Links are not allowed in file paths');
        }
    }
    return current;
}

/**
 * Walk regular files recursively, skipping links. Strip the entire suffix
 * so `pack/intro.v2.memoryblock.json` yields `pack/intro.v2`.
 * @param {string} root Absolute directory to search.
 * @param {string} suffix Exact suffix to match, including its leading dot.
 * @param {string} [prefix] Directory prefix carried through recursive calls.
 * @returns {Generator<string>} Paths relative to root, without the suffix.
 */
export function* listPaths(root, suffix, prefix = '') {
    const dir = path.join(root, prefix);
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (excluded(entry.name)) continue;
        if (entry.isDirectory()) {
            yield* listPaths(root, suffix, prefix + entry.name + '/');
        } else if (entry.isFile() && entry.name.endsWith(suffix) && entry.name.length > suffix.length) {
            yield prefix + entry.name.slice(0, -suffix.length);
        }
    }
}

/**
 * Create the file operations shared by the desktop and web APIs.
 * Repositories can mix scripts, narrators and assets at any depth.
 * @param {string} root Absolute path to the user's sources directory.
 */
export function sourceFiles(root) {
    fs.mkdirSync(root, { recursive: true });

    /** Reserve the leading @ for bundled scripts, which are read-only here.
     * @param {string} scriptPath
     */
    function scriptFile(scriptPath) {
        if (typeof scriptPath !== 'string' || !scriptPath || scriptPath.startsWith('@') ||
            /[/. ]$|\.js$/.test(scriptPath)) {
            throw new Error('Expected an extensionless user script path');
        }
        return resolveFile(root, scriptPath + '.js');
    }

    /** Check the home-relative destination before resolving it under sources/.
     * @param {string} dePath
     */
    function uploadPath(dePath) {
        if (typeof dePath !== 'string' || !dePath.startsWith('sources/')) {
            throw new Error('Expected a destination under sources/');
        }
        return resolveFile(root, dePath.slice('sources/'.length));
    }

    return {
        /** List script paths by filename without executing or parsing scripts. */
        listScriptFiles() {
            return [
                ...Array.from(listPaths(root, '.js')).filter(key => !key.startsWith('@')),
                ...Array.from(listPaths(defaults, '.js'), key => '@' + key),
            ];
        },

        /**
         * Create missing directories and fail if the script already exists.
         * @param {string} scriptPath
         * @param {string} [header] Initial file contents.
         */
        newScriptFile(scriptPath, header = '') {
            const file = scriptFile(scriptPath);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, header, { flag: 'wx' });
        },

        /**
         * Move only the script. Other files in its directory may be shared
         * by several scripts in the repository.
         * @param {string} oldPath
         * @param {string} newPath
         */
        moveScriptFile(oldPath, newPath) {
            const from = scriptFile(oldPath);
            const to = scriptFile(newPath);
            if (!fs.statSync(from).isFile()) throw new Error('Expected a script file');
            if (fs.existsSync(to)) throw new Error('New script file already exists');
            fs.mkdirSync(path.dirname(to), { recursive: true });
            fs.renameSync(from, to);
        },

        /** Delete the script and leave its directory and assets in place.
         * @param {string} scriptPath
         */
        deleteScriptFile(scriptPath) {
            fs.unlinkSync(scriptFile(scriptPath));
        },

        /** Replace the contents of an existing script.
         * @param {string} scriptPath
         * @param {string} content Complete UTF-8 source text.
         */
        updateScriptFile(scriptPath, content) {
            const file = scriptFile(scriptPath);
            if (!fs.existsSync(file)) throw new Error('Script file does not exist');
            fs.writeFileSync(file, content, 'utf8');
        },

        /**
         * Write a repository file verbatim, including JavaScript and JSON.
         * An upload replaces any existing file at the destination.
         * @param {string} dePath Home-relative path starting with sources/.
         * @param {Uint8Array | ArrayBuffer} bytes
         */
        async uploadBytesToDEPath(dePath, bytes) {
            const file = uploadPath(dePath);
            if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
            if (!(bytes instanceof Uint8Array)) throw new Error('Expected byte data');
            await fs.promises.mkdir(path.dirname(file), { recursive: true });
            await fs.promises.writeFile(file, bytes);
            return true;
        },

        /** Remove one file using the same path convention as uploads.
         * @param {string} dePath
         */
        async deleteFileFromDEPath(dePath) {
            await fs.promises.unlink(uploadPath(dePath));
            return true;
        },

        /**
         * Find narrator definitions by their .narrator.json suffix. Skip bad
         * definitions individually so other repositories remain discoverable.
         * @param {string} [language] Exact language code, or "all", "*" or ""
         * to include every language.
         */
        listNarrators(language = 'all') {
            const narrators = [];
            for (const key of listPaths(root, '.narrator.json')) {
                try {
                    const file = resolveFile(root, key + '.narrator.json');
                    const { asset, language: lang, transcript = '', tags = [] } = JSON.parse(fs.readFileSync(file, 'utf8'));
                    if (!asset || typeof asset !== 'string' || !lang || typeof lang !== 'string') continue;
                    if (!['all', '', '*', lang].includes(language)) continue;
                    if (typeof transcript !== 'string' || transcript.length > 1000) continue;
                    if (!Array.isArray(tags) || !tags.every(tag => typeof tag === 'string')) continue;
                    narrators.push({ asset, language: lang, transcript, tags });
                } catch (error) {
                    console.warn('Skipping unreadable narrator', key, error);
                }
            }
            return narrators;
        },
    };
}
