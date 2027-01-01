import { assetFolder, sourcePath } from '../source-paths.js';
import { playCancelSound, playConfirmSound } from '../../sound.js';

/**
 * Prompt for a filename and an optional folder relative to sources/.
 * Keep the dialog open on failure so the user can correct either field.
 * @param {string} kind
 * @param {string} folder
 * @returns {Promise<string>} The new path, or an empty string on cancellation.
 */
export function createFile(kind, folder) {
    return new Promise(resolve => {
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', 'New ' + kind);
        dialog.setAttribute('confirmation', 'true');
        dialog.setAttribute('confirm-text', 'Create');
        dialog.setAttribute('cancel-text', 'Cancel');
        dialog.innerHTML = `
            <app-overlay-input label="Folder path (optional)" aria-key="f" input-placeholder="e.g. my-world/chapters"></app-overlay-input>
            <app-overlay-input label="${kind} name" aria-key="n" input-placeholder="e.g. first-encounter"></app-overlay-input>
            <div role="alert" style="color:#ff9797"></div>`;
        const [location, filename] = /** @type {NodeListOf<HTMLElement & {getValue(): string}>} */ (
            dialog.querySelectorAll('app-overlay-input')
        );
        if (!folder.startsWith('@')) location.setAttribute('input-default-value', folder);
        dialog.addEventListener('cancel', () => {
            if (dialog.inert) return;
            dialog.remove();
            playCancelSound();
            resolve('');
        });
        dialog.addEventListener('confirm', async () => {
            if (dialog.inert) return;
            dialog.inert = true;
            try {
                const name = filename.getValue().trim();
                const block = kind === 'Memory Block';
                const path = sourcePath(location.getValue(), name, block ? 'block' : 'script');
                if (block) {
                    const id = await window.API.newDatabase();
                    try {
                        await window.API.saveDatabaseAsMemoryBlock(id, path, name, null, true);
                    } finally {
                        await window.API.closeDatabase(id);
                    }
                } else {
                    const initial = kind === 'World' ? { type: 'world', metadata: { asset: assetFolder(path) + '/image' } }
                        : kind === 'Character' ? { type: 'characters' } : {};
                    await window.API.newScriptFile(path, '//@placeholder\n\nengine.exports = ' + JSON.stringify(initial) + ';');
                    // The editor needs the preview before the debounced watcher fires.
                    await window.JS_ENGINE_UPDATE(path)
                        .catch(error => console.warn('Cannot preview new script', path, error));
                }
                dialog.remove();
                playConfirmSound();
                resolve(path);
            } catch (error) {
                const message = dialog.querySelector('div');
                if (message) message.textContent = error instanceof Error ? error.message : String(error);
            } finally {
                dialog.inert = false;
            }
        });
        document.body.append(dialog);
    });
}
