import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { resolveFile, sourceFiles, sourceLocation } from '../source-files.js';

const sources = path.join(process.env.HOME || process.env.USERPROFILE || '.', '.dreamengine', 'sources');

/** @param {string} scriptPath Full extensionless path, including @ for bundled scripts. */
export async function localResolver(scriptPath) {
    const { root, key } = sourceLocation(sources, scriptPath);
    if (!key || key.endsWith('.js') || key.endsWith('/')) throw new Error('Invalid script path');
    const file = resolveFile(root, key + '.js');
    return { src: await readFile(file, 'utf8'), srcUrl: pathToFileURL(file).href };
}

export async function localListResolver() {
    return sourceFiles(sources).listScriptFiles();
}
