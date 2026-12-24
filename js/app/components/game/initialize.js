import { loadPlayCharacters } from '../play/character-card.js';

/**
 * @param {import('../game.js').GameOverlay} game
 * @param {() => Promise<unknown>} start
 */
async function initializeEngine(game, start) {
    if (!game.isConnected || game.failed) throw new DOMException('Game closed', 'AbortError');
    game.initializingEngine = true;
    try {
        await start();
    } finally {
        game.initializingEngine = false;
    }
    if (!game.isConnected || game.failed) throw new DOMException('Game closed', 'AbortError');
}

/** Restore the saved engine state, including its script order and player settings.
 * @param {import('../game.js').GameOverlay} game
 * @returns {Promise<{userId: string, lastConversationAndMessageInfo: { conversation: DEConversation | null, message: DEConversationMessage | null }}>}
 */
export async function initializeSavedGame(game) {
    await window.ENGINE_WORKER_CLIENT.jsEngineRecreate();
    await initializeEngine(game, () => window.ENGINE_WORKER_CLIENT.initializeFromStoredState({
        namespace: game.getAttribute('world-namespace') || '',
        scriptId: game.getAttribute('world-id') || '',
        saveFile: game.getAttribute('save-file') || '',
    }));

    const userId = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ["user"]});
    const lastConversationAndMessageInfo = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ["utils", "conversations", "getLastConversationAndMessageForCharacter"], call: [userId]});

    return {
        userId,
        lastConversationAndMessageInfo,
    };
}

/**
 * Initialize a new world using setup attributes supplied by app-play.
 * Kept apart from the game controller and scene-selection presentation.
 * @param {import('../game.js').GameOverlay} game
 * @returns {Promise<{userId: string, lastConversationAndMessageInfo: { conversation: DEConversation | null, message: DEConversationMessage | null }}>}
 */
export async function initializeNewGame(game) {
    /** @type {string[]} */
    const partyCharacters = JSON.parse(game.getAttribute('party-characters') || '[]');
    const isSelfInsert = game.getAttribute('is-self-insert') === 'true';
    await window.ENGINE_WORKER_CLIENT.jsEngineRecreate();
    const world = {
        namespace: game.getAttribute('world-namespace') || '',
        id: game.getAttribute('world-id') || '',
    };
    await window.ENGINE_WORKER_CLIENT.jsEngineImportScript(world);

    if (partyCharacters.length > 0) {
        const characters = await loadPlayCharacters(world);
        const sources = new Map(characters.map(character => [character.scriptGivenId, character]));
        const selectedIds = new Set(partyCharacters);
        const imported = new Set([`${world.namespace}/${world.id}`]);
        for (const scriptGivenId of selectedIds) {
            const source = sources.get(scriptGivenId);
            if (!source) throw new Error('Selected party character ' + scriptGivenId + ' is not exposed.');
            const key = source.namespace + '/' + source.id;
            if (imported.has(key)) continue;
            imported.add(key);
            await window.ENGINE_WORKER_CLIENT.jsEngineImportScript({ namespace: source.namespace, id: source.id });
        }
    }

    const playMode = game.getAttribute('play-mode') === 'suggest' ? 'suggest' : 'instruct';

    const simulationType = (await window.API.getConfigValue('simulationType')).toLowerCase();
    const userMode = simulationType === 'storymaster' || simulationType === 'disembodied' ? simulationType : 'standard';
    const lyricismAttribute = game.getAttribute('lyricism');
    const lyricism = lyricismAttribute === 'low' || lyricismAttribute === 'medium' || lyricismAttribute === 'high'
        ? lyricismAttribute : 'none';
    const lyricalEffect = game.getAttribute('lyrical-effect')?.trim();

    /** @type {DEMinimalCharacterReference | null} */
    let user = null;
    if (isSelfInsert) {
        // Pull every DEMinimalCharacterReference field from the user
        // config. When picking an existing character we leave `user`
        // null and let the engine assume that character's identity
        // afterwards.
        const cfg = window.API.getConfigValue;
        const [
            name, sex, gender,
            heightCm, weightKg, ageYears,
            carryingCapacityLiters, carryingCapacityKg,
            maintenanceCaloriesPerDay, maintenanceHydrationLitersPerDay,
            rangeMeters, locomotionSpeedMetersPerSecond,
            shortDescription, shortDescriptionTopNakedAdd, shortDescriptionBottomNakedAdd,
            stealth, perception, attractiveness, charisma,
            tier, tierValue, apparentTier, apparentTierValue, powerGrowthRate,
            species, speciesType, race, groupBelonging, initialClothing, initialClothingFitment,
            blindness, deafness, initialLanguages, languageAdquisitionRate
        ] = await Promise.all([
            cfg('user.name'), cfg('user.sex'), cfg('user.gender'),
            cfg('user.heightCm'), cfg('user.weightKg'), cfg('user.ageYears'),
            cfg('user.carryingCapacityLiters'), cfg('user.carryingCapacityKg'),
            cfg('user.maintenanceCaloriesPerDay'), cfg('user.maintenanceHydrationLitersPerDay'),
            cfg('user.rangeMeters'), cfg('user.locomotionSpeedMetersPerSecond'),
            cfg('user.shortDescription'), cfg('user.shortDescriptionTopNakedAdd'), cfg('user.shortDescriptionBottomNakedAdd'),
            cfg('user.stealth'), cfg('user.perception'), cfg('user.attractiveness'), cfg('user.charisma'),
            cfg('user.tier'), cfg('user.tierValue'), cfg('user.apparentTier'), cfg('user.apparentTierValue'), cfg('user.powerGrowthRate'),
            cfg('user.species'), cfg('user.speciesType'), cfg('user.race'), cfg('user.groupBelonging'), cfg('user.initialClothing'), cfg('user.initialClothingFitment'),
            cfg('user.blindness'), cfg('user.deafness'), cfg('user.initialLanguages'), cfg('user.languageAdquisitionRate')
        ]);

        const actualInitialClothing = initialClothing || "auto";
        const actualInitialClothingFitment = initialClothingFitment || "normal";

        const genderSrc = gender || sex || "male";
        const genderValue = genderSrc === "male" ? 0.0 : (genderSrc === "female" ? 1.0 : 0.5);

        user = {
            id: "character-0",
            script: "",
            scriptGivenId: "",
            unknownName: (species || 'human') ? "Stranger" : "Unknown Creature",
            unknownSelfName: "Unnamed Creature",
            startsWithoutName: false,
            name: game.getAttribute('character-name') || name || 'Unnamed Dreamer',
            attention: 0.5,
            metadata: {
                assets: {
                    neutral: game.getAttribute('character-asset') || 'profile',
                },
            },
            clothing: actualInitialClothing !== "auto" ? "custom" : (actualInitialClothingFitment === "tight" ? "auto-tight" : (actualInitialClothingFitment === "loose" ? "auto-loose" : "auto")),
            sex: sex || "male",
            genderAppearance: genderValue,
            genderAppearanceByExternals: 0.5,
            pronouns: genderValue === 0.0 ? "male" : (genderValue === 1.0 ? "female" : "ambiguous"),
            heightCm: typeof heightCm === "number" ? Number(heightCm) : 175,
            weightKg: typeof weightKg === "number" ? Number(weightKg) : 70,
            ageYears: typeof ageYears === "number" ? Number(ageYears) : 25,
            carryingCapacityLiters: typeof carryingCapacityLiters === "number" ? Number(carryingCapacityLiters) : 50,
            carryingCapacityKg: typeof carryingCapacityKg === "number" ? Number(carryingCapacityKg) : 50,
            maintenanceCaloriesPerDay: typeof maintenanceCaloriesPerDay === "number" ? Number(maintenanceCaloriesPerDay) : 2000,
            maintenanceHydrationLitersPerDay: typeof maintenanceHydrationLitersPerDay === "number" ? Number(maintenanceHydrationLitersPerDay) : 2,
            rangeMeters: typeof rangeMeters === "number" ? Number(rangeMeters) : 10000,
            locomotionSpeedMetersPerSecond: typeof locomotionSpeedMetersPerSecond === "number" ? Number(locomotionSpeedMetersPerSecond) : 1.4,
            shortDescription: shortDescription || '',
            shortDescriptionTopNakedAdd: shortDescriptionTopNakedAdd || null,
            shortDescriptionBottomNakedAdd: shortDescriptionBottomNakedAdd || null,
            stealth: typeof stealth === "number" ? Number(stealth) : 0.5,
            perception: typeof perception === "number" ? Number(perception) : 0.5,
            attractiveness: typeof attractiveness === "number" ? Number(attractiveness) : 0.5,
            charisma: typeof charisma === "number" ? Number(charisma) : 0.5,
            tier: tier || "human",
            tierValue: typeof tierValue === "undefined" ? 50 : Number(tierValue),
            apparentTier: apparentTier || "human",
            apparentTierValue: typeof apparentTierValue === "undefined" ? 50 : Number(apparentTierValue),
            powerGrowthRate: typeof powerGrowthRate === "undefined" ? 0.25 : Number(powerGrowthRate),
            species: species || 'human',
            speciesType: speciesType || 'humanoid',
            race: race || null,
            groupBelonging: groupBelonging || [],
            blindness: blindness || "no",
            deafness: deafness || "no",
            initialLanguages: initialLanguages?.length ? initialLanguages : ["english"],
            languageAdquisitionRate: languageAdquisitionRate ?? 0.0001,
        };

    }

    await initializeEngine(game, () => window.ENGINE_WORKER_CLIENT.initialize({
        user,
        playMode,
        userMode,
        lyricism,
        lyricismAppliesTo: userMode !== 'standard' && lyricism !== 'none' && game.getAttribute('lyricism-applies-to') === 'party' ? 'party' : 'user',
        lyricalEffects: lyricism !== 'none' && lyricalEffect ? [lyricalEffect] : [],
    }));

    const dreamStability = game.getAttribute('dream-stability') || 'stable';
    await window.ENGINE_WORKER_CLIENT.setDreamStability({ stability: dreamStability === "stable" ? 1 : (dreamStability === "unstable" ? 0.99 : 0.95) });

    // Absence keeps every narrator setting supplied by the world untouched.
    if (game.hasAttribute('narrator-voice')) {
        await window.ENGINE_WORKER_CLIENT.forceSetDEObject({
            path: ['state', '__INTERNAL_NARRATOR_OVERRIDE'],
            value: { asset: game.getAttribute('narrator-voice') },
        });
    }

    // Only selected exposed characters join the party, even when their script adds others.
    const scriptGivenId = game.getAttribute('character-script-given-id') || '';
    if (partyCharacters.length > 0) {
        for (const partyId of new Set(partyCharacters)) {
            await window.ENGINE_WORKER_CLIENT.addCharacterToPartyByScriptGivenId({ charScriptGivenId: partyId });
        }
    }

    if (!isSelfInsert) {
        await window.ENGINE_WORKER_CLIENT.assumeCharacterIdentityByScriptGivenId({ charScriptGivenId: scriptGivenId });
    }

    const userId = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ["user"]});
    // add ourselves to the party
    await window.ENGINE_WORKER_CLIENT.addCharacterToParty({ charId: userId });
    const overrides = game.getAttribute('exposed-properties');
    if (overrides) await window.ENGINE_WORKER_CLIENT.applyExposedProperties(JSON.parse(overrides));
    const lastConversationAndMessageInfo = await window.ENGINE_WORKER_CLIENT.queryDEObject({ path: ["utils", "conversations", "getLastConversationAndMessageForCharacter"], call: [userId]});

    return {
        userId,
        lastConversationAndMessageInfo,
    };
}
