import fs from 'fs';
import path from 'path';

/**
 * Paths are relative to the watched root, use forward slashes and omit .js.
 * Created and modified scripts have no options.
 *
 * @typedef {Object} ScriptChange
 * @property {string} path - Original path for moves and deletions.
 * @property {{ deleted?: boolean, moved?: { newPath: string } }} [options]
 */

/**
 * Watch scripts recursively and report creations, edits, deletions and moves.
 *
 * Events are debounced so a burst of filesystem notifications for the same save
 * collapses into a single callback per file.
 *
 * Move detection is best-effort: on disk a move shows up as a deletion of the
 * old path plus a creation of the new path. When exactly one file disappears
 * and exactly one (rename-originated) file appears within the same debounce
 * window, it is reported as a move; otherwise the events are reported
 * individually (deleted vs. changed). Content modifications never participate in
 * move detection, which keeps an unrelated edit from being mistaken for a move.
 *
 * @param {string} scriptFolder - Absolute path to the scripts root directory.
 * @param {(change: ScriptChange) => void} onChange - Called once per affected file after debouncing.
 * @param {{ debounceMs?: number, system?: boolean }} [opts] Prefix both ends of a system move with `@`.
 * @returns {fs.FSWatcher}
 */
export function watchScripts(scriptFolder, onChange, opts = {}) {
    const debounceMs = opts.debounceMs ?? 500;

    /**
     * Each script path maps to whether a rename occurred during this window.
     * @type {Map<string, boolean>}
     */
    const touched = new Map();
    /** @type {ReturnType<typeof setTimeout> | null} */
    let timeout = null;

    const flush = () => {
        timeout = null;
        /** @type {string[]} */
        const gone = [];
        /** @type {string[]} */
        const appeared = [];
        /** @type {string[]} */
        const modified = [];

        for (const [scriptPath, renamed] of touched) {
            const exists = fs.existsSync(path.join(scriptFolder, scriptPath + '.js'));
            const key = opts.system ? '@' + scriptPath : scriptPath;
            if (!exists) gone.push(key);
            else if (renamed) appeared.push(key);
            else modified.push(key);
        }
        touched.clear();

        // Best-effort move detection: exactly one disappearance paired with
        // exactly one appearance within the window is treated as a move.
        if (gone.length === 1 && appeared.length === 1) {
            onChange({ path: gone[0], options: { moved: { newPath: appeared[0] } } });
        } else {
            for (const path of gone) onChange({ path, options: { deleted: true } });
            for (const path of appeared) onChange({ path });
        }
        for (const path of modified) onChange({ path });
    };

    return fs.watch(scriptFolder, { recursive: true }, (eventType, filename) => {
        if (!filename || !filename.endsWith('.js')) return;
        const parts = filename.split(/[\\/]/);
        if (parts.includes('.git') || parts.includes('node_modules')) return;
        const scriptPath = parts.join('/').slice(0, -3);
        if (!scriptPath || (!opts.system && scriptPath.startsWith('@'))) return;

        touched.set(scriptPath, eventType === 'rename' || touched.get(scriptPath) === true);

        if (timeout) clearTimeout(timeout);
        timeout = setTimeout(flush, debounceMs);
    });
}
