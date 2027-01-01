import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { resolveFile, sourceFiles } from '../source-files.js';

const sources = path.join(process.env.HOME || process.env.USERPROFILE || '.', '.dreamengine', 'sources');
const defaults = fileURLToPath(new URL('../default-scripts/', import.meta.url));

/** @param {string} scriptPath Full extensionless path, including @ for bundled scripts. */
export async function localResolver(scriptPath) {
    const bundled = scriptPath.startsWith('@');
    const key = bundled ? scriptPath.slice(1) : scriptPath;
    if (!key || key.endsWith('.js') || key.endsWith('/')) throw new Error('Invalid script path');
    const file = resolveFile(bundled ? defaults : sources, key + '.js');
    return { src: await readFile(file, 'utf8'), srcUrl: pathToFileURL(file).href };
}

export async function localListResolver() {
    return sourceFiles(sources).listScriptFiles();
}
