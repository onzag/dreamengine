// import dialog
import './components/dialog.js';
import { hasOpenDialogs } from './components/dialog-state.js';
import { showInferenceSummary } from './components/inference-summary.js';
import './components/overlay.js';
import './components/settings.js';
import './components/character.js';
import './components/wizard/character-wizard.js';
import './components/world.js';
import './components/manage.js';
import './components/license.js';
import './components/other-attributions.js';
import './components/play.js';
import './components/game.js';
import { loadLanguage, supportedLanguages } from './localization/index.js';
import '../api.js';

function detectBestLanguage() {
    const preferred = Array.from(navigator.languages?.length ? navigator.languages : [navigator.language || 'en']);
    for (const pref of preferred) {
        if (supportedLanguages.includes(pref)) return pref;
        const primary = pref.split('-')[0];
        if (supportedLanguages.includes(primary)) return primary;
    }
    return 'en';
}

import { EngineWorkerClient } from "../worker-sandbox/client.js";

import {
    playConfirmSound, playHoverSound, toggleAmbience,
    toggleFX, isAmbienceEnabled, isFXEnabled,
    stopAllAmbiencesAndStartNewOne
} from './sound.js';
import { INFERENCE_ADAPTERS } from '../engine/inference/all.js';

const initialPromise = new Promise((resolve, reject) => {
    window.API.getDreamEnginePaths().then((paths) => {
        window.DREAMENGINE_HOME = paths[0];
        window.DREAMENGINE_DEFAULT_SCRIPTS_HOME = paths[1];
        window.API.getConfigValue('language').then((lang) => {
            if (lang === "auto") {
                lang = null;
            }
            window.DREAMENGINE_LANGUAGE = lang || detectBestLanguage();
            loadLanguage(window.DREAMENGINE_LANGUAGE).then(resolve).catch(reject);
        }).catch(reject);
    }).catch(reject);
});

function exitGame() {
    const dialog = document.createElement('app-dialog');
    dialog.setAttribute('dialog-title', 'Are you sure you want to exit?');
    dialog.setAttribute("confirmation", "true");
    dialog.setAttribute("confirm-text", "Exit");
    dialog.setAttribute("cancel-text", "Cancel");
    dialog.addEventListener('confirm', () => {
        window.API.closeApp();
    });
    dialog.addEventListener('cancel', () => {
        document.body.removeChild(dialog);
    });
    document.body.appendChild(dialog);
}

// Get all menu buttons and add event listeners
const buttons = document.querySelectorAll('.menu-btn');
buttons.forEach(button => {
    button.addEventListener('mouseenter', playHoverSound);
});

const exitBtn = document.getElementById('exit-btn');
exitBtn?.addEventListener('click', function () {
    exitGame();
});

const newCharacterBtn = document.getElementById('new-character-btn');
newCharacterBtn?.addEventListener('click', async () => {
    await initialPromise;

    const overlay = document.createElement("app-character");
    document.body.appendChild(overlay);
    overlay.addEventListener('close', () => {
        document.body.removeChild(overlay);
    });
});

const newWorldBtn = document.getElementById('new-world-btn');
newWorldBtn?.addEventListener('click', async () => {
    await initialPromise;

    const overlay = document.createElement("app-world");
    document.body.appendChild(overlay);
    overlay.addEventListener('close', () => {
        document.body.removeChild(overlay);
    });
});

const openSettingsBtn = document.getElementById('open-settings-btn');
openSettingsBtn?.addEventListener('click', async () => {
    await initialPromise;
    const overlay = document.createElement("app-settings");
    document.body.appendChild(overlay);
    overlay.addEventListener('close', () => {
        document.body.removeChild(overlay);
    });
});


const playBtn = document.getElementById('play-btn');
playBtn?.addEventListener('click', async () => {
    playConfirmSound();
    await initialPromise;
    const overlay = document.createElement('app-play');
    document.body.appendChild(overlay);
    overlay.addEventListener('cancel', () => {
        document.body.removeChild(overlay);
    });
    overlay.addEventListener('start', (/** @type {any} */ e) => {
        const detail = e.detail || {};
        const world = detail.world || {};
        const character = detail.character || {};
        const isSelfInsert = detail.identity ? detail.identity.scriptGivenId === null : character.scriptKey === '__self__';

        overlay.setAttribute("inert", "true");

        const game = document.createElement('app-game');
        game.setAttribute('character-name', character.name || '');
        if (character.scriptKey) game.setAttribute('character-script-key', character.scriptKey);
        game.setAttribute('character-asset', character.asset || '');
        game.setAttribute('is-self-insert', isSelfInsert ? 'true' : 'false');
        game.setAttribute('character-script-given-id', detail.identity?.scriptGivenId || '');
        game.setAttribute('play-mode', detail.identity?.mode || 'instruct');
        if (detail.narratorVoice !== undefined) game.setAttribute('narrator-voice', detail.narratorVoice);
        game.setAttribute('world-path', world.path || '');
        game.setAttribute('mode', detail.mode || '');
        game.setAttribute('save-file', detail.saveFile || '');
        game.setAttribute('party-characters', JSON.stringify(detail.partyCharacters || []));
        if (detail.exposedProperties) game.setAttribute('exposed-properties', JSON.stringify(detail.exposedProperties));
        game.setAttribute('dream-stability', detail.dreamStability || 'stable');
        game.setAttribute('lyricism', detail.lyricism || 'none');
        game.setAttribute('lyricism-applies-to', detail.lyricismAppliesTo || 'user');
        if (detail.lyricalEffect) game.setAttribute('lyrical-effect', detail.lyricalEffect);

        game.addEventListener('exit', () => {
            document.body.removeChild(game);
        });

        setTimeout(() => {
            document.body.appendChild(game);
            makeSoundButtonsOnlyInert(false);
            setTimeout(() => {
                if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
            }, 300);
        }, 4000);
    });
});

const manageBtn = document.getElementById('manage-btn');
manageBtn?.addEventListener('click', async () => {
    await initialPromise;
    const overlay = document.createElement("app-manage");
    document.body.appendChild(overlay);
    overlay.addEventListener('close', () => {
        document.body.removeChild(overlay);
    });
});

// Get all footer links and add event listeners
const footerLinks = document.querySelectorAll('.footer a');
footerLinks.forEach(link => {
    link.addEventListener('mouseenter', playHoverSound);
    link.addEventListener('click', function () {
        playConfirmSound();
    });
});

/**
 * @param {string} tagName 
 */
async function showCreditsOverlay(tagName) {
    await initialPromise;
    const overlay = document.createElement(tagName);
    document.body.appendChild(overlay);
    overlay.addEventListener('close', async () => {
        document.body.removeChild(overlay);
        await stopAllAmbiencesAndStartNewOne([{ id: 'dream-ambience', srcs: [{ src: window.DREAM_AMBIENCE_CHOSEN, fadeDurationMs: 1000, volume: window.DREAM_AMBIENCE_CHOSEN_VOLUME }] }], 1000);
    });
    await stopAllAmbiencesAndStartNewOne([{ id: 'credits', srcs: [{ src: './sounds/credits.mp3', fadeDurationMs: 1000, volume: 1.2 }] }], 1000);
}

const licenseLink = document.getElementById('license-link');
licenseLink?.addEventListener('click', () => showCreditsOverlay('app-license'));

const otherAttributionsLink = document.getElementById('attributions-link');
otherAttributionsLink?.addEventListener('click', () => showCreditsOverlay('app-other-attributions'));

let requestingInferenceSummary = false;
document.addEventListener("keydown", async (e) => {
    if (e.key === 'F9' && !e.defaultPrevented && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (!WORKER_READY || requestingInferenceSummary || hasOpenDialogs()) return;
        e.preventDefault();
        requestingInferenceSummary = true;
        try {
            const summary = await client.getInferenceSummary();
            if (summary !== null && !hasOpenDialogs()) showInferenceSummary(summary);
        } catch (error) {
            console.error('Could not read the inference summary', error);
        } finally {
            requestingInferenceSummary = false;
        }
        return;
    }
    if (window.API.mode !== "web") {
        if (e.key === "Enter" && e.altKey) {
            window.API.toggleFullScreen();
            // Force focus on body to trigger repaint

        }
        if (e.key === "F12") {
            window.API.openDevTools();
        }
    }
    if (
        e.key === "Escape" &&
        !document.querySelector('app-dialog') &&
        !document.querySelector('app-character') &&
        !document.querySelector('app-world') &&
        !document.querySelector('app-settings') &&
        !document.querySelector('app-manage') &&
        !document.querySelector('app-license') &&
        !document.querySelector('app-other-attributions') &&
        !document.querySelector('app-cardtype-wizard') &&
        !document.querySelector('app-world-wizard') &&
        !document.querySelector('app-memory-wizard') &&
        !document.querySelector('app-play') &&
        !document.querySelector('app-game')
    ) {
        exitGame();
    }
});

document.querySelector(".fx")?.addEventListener("click", () => {
    playConfirmSound();
    const wasToggledTo = toggleFX();
    if (wasToggledTo) {
        playConfirmSound();
        document.querySelector(".fx")?.classList.add("enabled");
    } else {
        document.querySelector(".fx")?.classList.remove("enabled");
    }
});

document.querySelector(".fx")?.addEventListener("mouseenter", (e) => {
    playHoverSound();

    // @ts-ignore
    e.currentTarget.querySelector("path").setAttribute("fill", "#FF6B6B");
});

document.querySelector(".fx")?.addEventListener("mouseleave", (e) => {
    // @ts-ignore
    e.currentTarget.querySelector("path").setAttribute("fill", "#ccc");
});

document.querySelector(".ambience")?.addEventListener("mouseenter", (e) => {
    playHoverSound();

    // @ts-ignore
    e.currentTarget.querySelector("path").setAttribute("fill", "#FF6B6B");
});

document.querySelector(".ambience")?.addEventListener("mouseleave", (e) => {
    // @ts-ignore
    e.currentTarget.querySelector("path").setAttribute("fill", "#ccc");
});

document.querySelector(".ambience")?.addEventListener("click", () => {
    playConfirmSound();
    const wasToggledTo = toggleAmbience();
    if (wasToggledTo) {
        document.querySelector(".ambience")?.classList.add("enabled");
    } else {
        document.querySelector(".ambience")?.classList.remove("enabled");
    }
});

let WORKER_READY = false;
let DOM_READY = false;

const array = new Uint32Array(1);
crypto.getRandomValues(array);

// used to use Math.random but somehow it was not random enough, so now we use crypto.getRandomValues to get a better random number
// the streaks were statistically improbable, but they happened often enough to be noticeable, so we switched to a better random number generator
const index = array[0] % 4;
window.DREAM_AMBIENCE_CHOSEN = [
    "./sounds/dream-2.mp3",
    "./sounds/dream-2.mp3",
    "./sounds/dream-2.mp3",
    "./sounds/dream-3.mp3",
][index];
window.DREAM_AMBIENCE_CHOSEN_VOLUME = [
    1.2,
    1.2,
    1.2,
    1.2,
][index];

// Initialize sound icons based on settings
window.addEventListener('DOMContentLoaded', () => {
    if (isFXEnabled()) {
        document.querySelector(".fx")?.classList.add("enabled");
    } else {
        document.querySelector(".fx")?.classList.remove("enabled");
    }

    if (isAmbienceEnabled()) {
        document.querySelector(".ambience")?.classList.add("enabled");
    } else {
        document.querySelector(".ambience")?.classList.remove("enabled");
    }

    setTimeout(async () => {
        DOM_READY = true;
        await stopAllAmbiencesAndStartNewOne([{ id: 'dream-ambience', srcs: [{ src: window.DREAM_AMBIENCE_CHOSEN, fadeDurationMs: 2000, volume: window.DREAM_AMBIENCE_CHOSEN_VOLUME }] }], 1000);
        if (WORKER_READY && DOM_READY) {
            removeLoadingBlur();
        }
    }, 500);
});

/**
 * @param {boolean} inert 
 */
function makeHomeInert(inert) {
    const content = document.querySelector('.content');
    const soundButtons = document.querySelector('.sound-buttons');
    if (soundButtons) {
        // @ts-expect-error
        soundButtons.inert = inert;
    }
    if (content) {
        // @ts-expect-error
        content.inert = inert;
    }
}

/**
 * @param {boolean} inert 
 */
function makeSoundButtonsOnlyInert(inert) {
    const soundButtons = document.querySelector('.sound-buttons');
    if (soundButtons) {
        // @ts-expect-error
        soundButtons.inert = inert;
    }
}

let LOADING_BLUR_OPEN = true;
function removeLoadingBlur() {
    if (!LOADING_BLUR_OPEN) {
        return;
    }
    LOADING_BLUR_OPEN = false;
    const loadingOverlay = document.getElementById('loading-overlay');
    if (loadingOverlay) {
        loadingOverlay.style.transition = 'opacity 1s ease';
        loadingOverlay.style.opacity = '0';
        makeHomeInert(false);
        setTimeout(() => {
            if (loadingOverlay.parentNode) {
                loadingOverlay.parentNode.removeChild(loadingOverlay);
            }

            setTimeout(() => {
                initialChecks();
            }, 100);
        }, 1000);
    }
}

/**
 * @type {*}
 */
let INFERENCE_ADAPTER_ERROR = null;
/**
 * @type {string|null}
 */
let INFERENCE_ADAPTER_WARNING = null;

/** @param {string} text */
function escapeHTML(text) {
    return String(text).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[character] || ""));
}

async function initialChecks() {
    // Check if the engine has any API keys configured, if not show the settings overlay
    const host = await window.API.getConfigValue('host');
    const inferenceAdapter = await window.API.getConfigValue('inferenceAdapter') || 'vLLM/Llama';
    const error = !INFERENCE_ADAPTERS[inferenceAdapter] ? (
        {
            title: "Inference Adapter Not Found",
            message: `The inference adapter "${inferenceAdapter}" is not available. Your configuration must be corrupted.`,
        }
    ) : await INFERENCE_ADAPTERS[inferenceAdapter].checkConfig(window.API.getConfigValue.bind(window.API));
    
    if (error) {
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', error.title);
        dialog.innerHTML = `<p tabindex="0" data-de-aria-text="true" style="white-space: pre-wrap; overflow-wrap: anywhere;">${escapeHTML(error.message)}</p>`;
        dialog.setAttribute("confirmation", "true");
        dialog.setAttribute("confirm-text", "Open Settings");
        dialog.setAttribute("cancel-text", "Ignore");
        dialog.addEventListener('confirm', () => {
            const settingsOverlay = document.createElement('app-settings');
            settingsOverlay.setAttribute("initial-section", "3");
            document.body.appendChild(settingsOverlay);
            settingsOverlay.addEventListener('close', () => {
                document.body.removeChild(settingsOverlay);
                setTimeout(() => {
                    secondChecks();
                }, 300);
            });
            document.body.removeChild(dialog);
        });
        dialog.addEventListener('cancel', () => {
            document.body.removeChild(dialog);
            setTimeout(() => {
                secondChecks();
            }, 300);
        });
        document.body.appendChild(dialog);
    } else if (INFERENCE_ADAPTER_ERROR) {
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', 'Could not Connect to Server');
        dialog.innerHTML = `<p tabindex="0" data-de-aria-text="true">Failed to initialize the inference adapter. Please check your API key and host configuration, and ensure that your API key has the necessary permissions.</p><br><p tabindex="0" data-de-aria-text="true" style="white-space: pre-wrap; overflow-wrap: anywhere;">Error details: ${escapeHTML(INFERENCE_ADAPTER_ERROR.message)}</p>`;

        if (window.API.mode === "web" && host.startsWith("wss")) {
            const certificateUrl = escapeHTML(`https://${host.replace("wss://", "")}`);
            dialog.innerHTML += `<br><br><p tabindex="0" data-de-aria-text="true">Since you are using the web version and connecting to a secure WebSocket (wss://), you may need to accept the self-signed certificate in your browser before the connection can be established, at <a tabindex="0" data-de-aria-key="l" href="${certificateUrl}" target="_blank">${certificateUrl}</a> then restart the app</p>`;
        }

        dialog.setAttribute("confirmation", "true");
        dialog.setAttribute("confirm-text", "Open Settings");
        dialog.setAttribute("cancel-text", "Ignore");
        dialog.addEventListener('confirm', () => {
            const settingsOverlay = document.createElement('app-settings');
            settingsOverlay.setAttribute("initial-section", "3");
            document.body.appendChild(settingsOverlay);
            settingsOverlay.addEventListener('close', () => {
                document.body.removeChild(settingsOverlay);
            });
            document.body.removeChild(dialog);
        });
        dialog.addEventListener('cancel', () => {
            document.body.removeChild(dialog);
        });
        document.body.appendChild(dialog);
    } else if (INFERENCE_ADAPTER_WARNING) {
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', 'Warning');
        dialog.innerHTML = `<p tabindex="0" data-de-aria-text="true" style="white-space: pre-wrap; overflow-wrap: anywhere;">There was a warning while initializing the inference adapter: ${escapeHTML(INFERENCE_ADAPTER_WARNING)}</p>`;
        dialog.setAttribute("confirmation", "true");
        dialog.setAttribute("confirm-text", "Open Settings");
        dialog.setAttribute("cancel-text", "Ignore");
        dialog.addEventListener('confirm', () => {
            const settingsOverlay = document.createElement('app-settings');
            settingsOverlay.setAttribute("initial-section", "3");
            document.body.appendChild(settingsOverlay);
            settingsOverlay.addEventListener('close', () => {
                document.body.removeChild(settingsOverlay);
            });
            document.body.removeChild(dialog);
        });
        dialog.addEventListener('cancel', () => {
            document.body.removeChild(dialog);
        });
        document.body.appendChild(dialog);
    } else {
        secondChecks();
    }
}

async function secondChecks() {
    // Check that all necessary user properties are set, if not show the settings overlay
    const requiredProperties = [
        'user.name', 'user.shortDescription',
        'user.heightCm', 'user.weightKg', 'user.ageYears',
        'user.carryingCapacityKg', 'user.carryingCapacityLiters',
        'user.maintenanceCaloriesPerDay', 'user.maintenanceHydrationLitersPerDay',
        'user.rangeMeters', 'user.locomotionSpeedMetersPerSecond',
        'user.stealth', 'user.perception', 'user.tierValue', 'user.powerGrowthRate',
        "user.attractiveness", "user.charisma",
    ];
    const missingProperties = [];
    for (const prop of requiredProperties) {
        const value = await window.API.getConfigValue(prop);
        if (!value) {
            missingProperties.push(prop);
            break;
        }
    }
    if (missingProperties.length > 0) {
        const dialog = document.createElement('app-dialog');
        dialog.setAttribute('dialog-title', 'Missing User Information');
        dialog.innerHTML = `<p tabindex="0" data-de-aria-text="true">Some required user information is missing. Please enter it in the settings to ensure the best experience.</p>`;
        dialog.setAttribute("confirmation", "true");
        dialog.setAttribute("confirm-text", "Open Settings");
        dialog.setAttribute("cancel-text", "Ignore");
        dialog.addEventListener('confirm', () => {
            const settingsOverlay = document.createElement('app-settings');
            settingsOverlay.setAttribute("initial-section", "0");
            document.body.appendChild(settingsOverlay);
            settingsOverlay.addEventListener('close', () => {
                document.body.removeChild(settingsOverlay);
            });
            document.body.removeChild(dialog);
        });
        dialog.addEventListener('cancel', () => {
            document.body.removeChild(dialog);
        });
        document.body.appendChild(dialog);
    }
}

console.log("Loading worker...");
const worker = new Worker('../worker-sandbox/index.js', { type: "module" });
const client = new EngineWorkerClient(worker);
client.ready.then(async () => {
    console.log("Worker is ready");

    await initialPromise;

    const scriptFiles = await window.API.listScriptFiles();

    await client.setScriptPaths(
        {
            // @ts-ignore
            defaultScriptsPath: window.DREAMENGINE_DEFAULT_SCRIPTS_HOME,
            userScriptsPath: window.DREAMENGINE_HOME + "/sources",
        },
    );
    await client.setScriptList({
        scripts: scriptFiles,
    });
    await client.jsEngineLoadScriptPreviews();

    const adapterName = await window.API.getConfigValue('inferenceAdapter') || 'vLLM/Llama';
    const config = await INFERENCE_ADAPTERS[adapterName].buildConfig(window.API.getConfigValue.bind(window.API));

    if (config) {
        try {
            await client.setupInferenceAdapter({
                config,
                adapterName,
            });

            const rs = await client.initializeInferenceAdapter(window.DREAMENGINE_LANGUAGE || 'en');
            if (rs.warning) {
                INFERENCE_ADAPTER_WARNING = rs.warning;
            }
        } catch (err) {
            console.error("Failed to initialize inference adapter:", err);
            INFERENCE_ADAPTER_ERROR = err;
        }
    }

    // Engine is ready to be used at this point
    WORKER_READY = true;

    if (WORKER_READY && DOM_READY) {
        removeLoadingBlur();
    }
}).catch((err) => {
    console.error("Worker failed to initialize:", err);
});

// Expose client on window
window.ENGINE_WORKER_CLIENT = client;

window.JS_ENGINE_UPDATE = async (path, options) => {
    try {
        await client.jsEngineUpdateScriptPreview(path, options || {});
    } finally {
        // Even a script with a syntax error must be visible in the explorer.
        window.dispatchEvent(new CustomEvent("scripts-updated", { detail: { path, options } }));
    }
};

// Auto-reload scripts when files change on disk
window.API.onScriptsChanged((path, options) => {
    console.log(`Script changed on disk: ${path}`, options);
    window.JS_ENGINE_UPDATE(path, options).catch((err) => {
        console.error("Failed to update JS engine:", err);
    });
});
