import { DEngine } from "./index.js";
import { getExternalDescriptionOfCharacter, getObjectiveFamilyBondRelation, isCharacterShelteredFromWeather, whatIsWeatherLikeForCharacter } from "./util/character-info.js";
import { makeTimestamp } from "./util/messages.js";
import { getWeatherSystemForLocationAndWeather } from "./util/world.js";

/**
 * @type {Object.<string, {run: (engine: DEngine, args: string[]) => Promise<string>, help: string, cheat?: boolean, args: string[]}>}
 */
export const commands = {
    "whereami": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }

            const { location: locationId, locationSlot } = await engine.deObject.database.getCharacterLocationAndLocationSlot(engine.deObject.user);
            if (!locationId) return "You are unplaced.";
            const DE = engine.deObject;
            const location = DE.world.locations[locationId];
            const slot = location.slots[locationSlot];
            const info = { char: DE.characters[DE.user] };
            const placeDescription = typeof location.description === "string" ? location.description : await location.description(info);
            const slotDescription = typeof slot.description === "string" ? slot.description : await slot.description(info);
            const placeName = DE.utils.templates.formatLocationName(locationId, DE.user);
            const slotName = DE.utils.templates.formatLocationSlotName(slot, DE.user, { type: "default" });
            return [`You are at: ${placeName}, at the slot: ${slotName}`, placeDescription || "No location description available.",
                slotDescription || "No slot description available."].join("\n\n");
        },
        help: "Displays your current location in the world.",
        cheat: false,
        args: [],
    },
    "whatisthetime": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            const time = engine.deObject.currentTime;
            const { location: locationId } = await engine.deObject.database.getCharacterLocationAndLocationSlot(engine.deObject.user);
            const location = locationId ? engine.deObject.world.locations[locationId] : null;
            const clockSystem = location?.clockSystem || engine.deObject.world.clockSystem;
            return `Current world time is: ${makeTimestamp(engine.deObject, clockSystem, time, false)}`;
        },
        help: "Displays the current world time.",
        cheat: false,
        args: [],
    },
    "whatistheweatherlike": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (!engine.deObject.user) {
                throw new Error("DEngine has no user character defined");
            }
            const { location: locationId, locationSlot } = await engine.deObject.database.getCharacterLocationAndLocationSlot(engine.deObject.user);
            if (!locationId) return "You are unplaced.";
            const currentLocation = engine.deObject.world.locations[locationId];
            const currentWeather = currentLocation.internalState.currentWeather;
            const isSheltered = await isCharacterShelteredFromWeather(engine.deObject, engine.deObject.characters[engine.deObject.user], currentWeather, locationId, locationSlot);
            const weatherSystem = getWeatherSystemForLocationAndWeather(engine.deObject, locationId, currentWeather);
            if (isSheltered.fullySheltered) {
                const noEffectDescription = typeof weatherSystem.noEffectDescription === "string" ? weatherSystem.noEffectDescription : await weatherSystem.noEffectDescription({
                    char: engine.deObject.characters[engine.deObject.user],
                });
                return `The current weather in your location is "${currentWeather}". However, you are fully sheltered from its effects. ${isSheltered.reason || ""}, therefore ${noEffectDescription || "no weather effects apply to you."}`;
            } else if (isSheltered.partiallySheltered) {
                const partialEffectDescription = typeof weatherSystem.partialEffectDescription === "string" ? weatherSystem.partialEffectDescription : await weatherSystem.partialEffectDescription({
                    char: engine.deObject.characters[engine.deObject.user],
                });
                return `The current weather in your location is "${currentWeather}". You are partially sheltered from its effects. ${isSheltered.reason || ""}, therefore ${partialEffectDescription || "some weather effects may apply to you."}`;
            } else if (isSheltered.negativelyExposed) {
                const negativeEffectsDescription = typeof weatherSystem.negativelyExposedDescription === "string" ? weatherSystem.negativelyExposedDescription : await weatherSystem.negativelyExposedDescription({
                    char: engine.deObject.characters[engine.deObject.user],
                });
                return `The current weather in your location is "${currentWeather}". You are negatively exposed to its effects. ${isSheltered.reason || ""}, therefore ${negativeEffectsDescription || "strongly negative weather effects apply to you."}`;
            } else {
                const effectDescription = typeof weatherSystem.fullEffectDescription === "string" ? weatherSystem.fullEffectDescription : await weatherSystem.fullEffectDescription({
                    char: engine.deObject.characters[engine.deObject.user],
                });
                return `The current weather in your location is "${currentWeather}". ${isSheltered.reason || ""}, therefore ${effectDescription || "all weather effects apply to you."}`;
            }
        },
        help: "Displays the current weather in your location and its effects and whether you are sheltered from it or not.",
        cheat: false,
        args: [],
    },
    "whatistheweatherlikefor": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (args.length === 0) {
                return "Usage: /whatistheweatherlikefor <character id>";
            }
            const characterId = args.join(" ");
            const character = engine.deObject.characters[characterId];
            if (!character) {
                return `Character "${characterId}" not found. Use /id <name> to look up a character's id.`;
            }
            const characterState = engine.deObject.stateFor[characterId];
            if (!characterState) {
                return `No state found for character "${characterId}".`;
            }
            return await whatIsWeatherLikeForCharacter(engine.deObject, character);
        },
        help: "Displays the current weather for a given character (by id) and its effects and whether they are sheltered from it or not.",
        cheat: true,
        args: ["<character id>"],
    },
    "whatwouldtheweatherbelikefor": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (args.length < 2) {
                return "Usage: /whatwouldtheweatherbelikefor <character id>, <location id>, <location slot id>\nOptions for location are: " + Object.keys(engine.deObject.world.locations).join(", ");
            }
            const characterId = args[0];
            const locationId = args[1];

            if (args.length < 3) {
                return `Usage: /whatwouldtheweatherbelikefor <character id>, <location id>, <location slot id>\nOptions for location slots in location "${locationId}" are: ` + Object.keys(engine.deObject.world.locations[locationId]?.slots || {}).join(", ");
            }

            const locationSlotId = args[2];

            const character = engine.deObject.characters[characterId];
            if (!character) {
                return `Character "${characterId}" not found. Use /id <name> to look up a character's id.`;
            }
            const location = engine.deObject.world.locations[locationId];
            if (!location) {
                return `Location "${locationId}" not found in the world, options are: ${Object.keys(engine.deObject.world.locations).join(", ")}`;
            }
            const slot = location.slots[locationSlotId];
            if (!slot) {
                return `Location slot "${locationSlotId}" not found in location "${locationId}", options are: ${Object.keys(location.slots).join(", ")}`;
            }
            const weatherThere = location.internalState.currentWeather;
            const isSheltered = await isCharacterShelteredFromWeather(engine.deObject, character, weatherThere, locationId, locationSlotId);
            const weatherSystem = getWeatherSystemForLocationAndWeather(engine.deObject, locationId, weatherThere);
            if (isSheltered.fullySheltered) {
                const noEffectDescription = typeof weatherSystem.noEffectDescription === "string" ? weatherSystem.noEffectDescription : await weatherSystem.noEffectDescription({
                    char: character,
                });
                return `Hypothetical - The current weather at (${locationId}, ${locationSlotId}) is "${weatherThere}". However, "${characterId}" would be fully sheltered from its effects. ${isSheltered.reason || ""}, therefore ${noEffectDescription || "no weather effects would apply to them."}`;
            } else if (isSheltered.partiallySheltered) {
                const partialEffectDescription = typeof weatherSystem.partialEffectDescription === "string" ? weatherSystem.partialEffectDescription : await weatherSystem.partialEffectDescription({
                    char: character,
                });
                return `Hypothetical - The current weather at (${locationId}, ${locationSlotId}) is "${weatherThere}". "${characterId}" would be partially sheltered from its effects. ${isSheltered.reason || ""}, therefore ${partialEffectDescription || "some weather effects might apply to them."}`;
            } else if (isSheltered.negativelyExposed) {
                const negativeEffectsDescription = typeof weatherSystem.negativelyExposedDescription === "string" ? weatherSystem.negativelyExposedDescription : await weatherSystem.negativelyExposedDescription({
                    char: character,
                });
                return `Hypothetical - The current weather at (${locationId}, ${locationSlotId}) is "${weatherThere}". "${characterId}" would be negatively exposed to its effects. ${isSheltered.reason || ""}, therefore ${negativeEffectsDescription || "strongly negative weather effects would apply to them."}`;
            } else {
                const effectDescription = typeof weatherSystem.fullEffectDescription === "string" ? weatherSystem.fullEffectDescription : await weatherSystem.fullEffectDescription({
                    char: character,
                });
                return `Hypothetical - The current weather at (${locationId}, ${locationSlotId}) is "${weatherThere}". ${isSheltered.reason || ""}, therefore ${effectDescription || "all weather effects would apply to them."}`;
            }
        },
        cheat: true,
        help: "Displays what the weather would be like for a given character (by id) if they were in a specified location and slot. Arguments are comma-separated.",
        args: ["<character id>", "<location id>", "<location slot id>"],
    },
    "whereis": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (args.length === 0) {
                return "Usage: /whereis <character id>";
            }
            const characterId = args.join(" ");
            const character = engine.deObject.characters[characterId];
            if (!character) {
                return `Character "${characterId}" not found. Use /id <name> to look up a character's id.`;
            }
            const stateOfCharacter = await engine.deObject.database.getCharacterLocationAndLocationSlot(characterId);
            if (!stateOfCharacter.location) return character.name + " is unplaced.";
            return `"${character.name}" (${characterId}) is currently at: ${stateOfCharacter.location}, at the slot: ${stateOfCharacter.locationSlot}.`;
        },
        help: "Displays the current location of a character in the world by their character id.",
        cheat: true,
        args: ["<character id>"],
    },
    "whoiswithme": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (!engine.deObject.user) {
                throw new Error("DEngine has no user character defined");
            }

            const userState = engine.deObject.stateFor[engine.deObject.user];
            if (!userState) {
                throw new Error(`No state found for character "${engine.deObject.user}".`);
            }

            let answer = `The following characters are interacting with you in your current location:\n\n`;

            if (!userState.conversationId) {
                return answer + "No one is currently interacting with you.";
            }

            const conversation = await engine.dataManager?.getConversation(userState.conversationId);
            if (!conversation) {
                return answer + "No one is currently interacting with you.";
            }
            for (const participantId of conversation.participants) {
                if (participantId === engine.deObject.user) {
                    continue;
                }
                const deadEnded = engine.deObject.stateFor[participantId]?.deadEnded && !engine.deObject.stateFor[participantId]?.dead;
                if (deadEnded) {
                    continue;
                }
                const characterInfo = engine.deObject.characters[participantId];
                if (characterInfo) {
                    answer += `- ${characterInfo.name} (${characterInfo.id}): ${(await getExternalDescriptionOfCharacter(engine.deObject, participantId, participantId, false, false)).descriptionForUser}\n`;
                }
            }
            return answer;
        },
        help: "Lists the characters that are interacting with you (locally or remotely) in your current location",
        cheat: false,
        args: [],
    },
    "wherecanigo": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (!engine.deObject.user) {
                throw new Error("DEngine has no user character defined");
            }
            return "TODO"
        },
        help: "Lists the locations you can go to from your current location",
        cheat: false,
        args: [],
    },
    "externaldescriptionfor": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (args.length === 0) {
                return "Usage: /externaldescriptionfor <character id>";
            }
            const characterId = args.join(" ");

            return (await getExternalDescriptionOfCharacter(engine.deObject, characterId, characterId, false, false)).descriptionForUser;
        },
        help: "Displays the current external description for a given character (by id), which is the description of them by their own perspective.",
        cheat: true,
        args: ["<character id>"],
    },
    "rawstatefor": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (args.length === 0) {
                return "Usage: /rawstatefor <character id>";
            }
            const characterId = args.join(" ");
            const character = engine.deObject.characters[characterId];
            if (!character) {
                return `Character "${characterId}" not found. Use /id <name> to look up a character's id.`;
            }
            const characterState = engine.deObject.stateFor[characterId];
            if (!characterState) {
                return `No state found for character "${characterId}".`;
            }
            const charStateShallowCopy = { ...characterState };
            // @ts-ignore
            delete charStateShallowCopy.history;
            return JSON.stringify(charStateShallowCopy, (_, value) => typeof value === "bigint" ? value.toString() : value, 2);
        },
        help: "Displays the raw JSON state for a given character (by id).",
        cheat: true,
        args: ["<character id>"],
    },

    // hard cheats
    "getbondvaluesfor": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (args.length < 2) {
                return "Usage: /getbondvaluesfor <character id>, <towards character id>";
            }
            const characterId = args[0];
            const otherCharacterId = args[1];
            const character = engine.deObject.characters[characterId];
            const otherCharacter = engine.deObject.characters[otherCharacterId];
            if (!character) {
                return `Character "${characterId}" not found. Use /id <name> to look up a character's id.`;
            }
            if (!otherCharacter) {
                return `Character "${otherCharacterId}" not found. Use /id <name> to look up a character's id.`;
            }
            const foundBond = engine.getDEObject().utils.bonds.getBondTowards(characterId, otherCharacterId);
            if (!foundBond) {
                return `No active bond found from "${characterId}" towards "${otherCharacterId}".`;
            }

            const isFamilyOfType = getObjectiveFamilyBondRelation(character, otherCharacter);

            let result = "";
            for (const [key, value] of Object.entries(foundBond.bondValue)) {
                result += `${key}: ${value}\n`;
            }

            return `${result}` +
            `Knows As: ${foundBond.knowsAs.join(", ")}\n` +
            `Believed Family Relationship: ${foundBond.seesAsFamilyRelation}\n` +
            `Believed Gender: ${foundBond.seesAsGender}\n` +
            `Objective Family relationship (if any): ${isFamilyOfType || "None"}`;
        },
        help: "Displays the first bond value between two characters (by id). Arguments are comma-separated.",
        cheat: true,
        args: ["<character id>", "<towards character id>"],
    },
    "setbondvaluefor": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (args.length < 5) {
                return "Usage: /setbondvaluefor <character id>, <towards character id>, <bond value id>, <reason>, <bond value [number]>";
            }
            const characterId = args[0];
            const otherCharacterId = args[1];
            const bondValueId = args[2];
            const reason = args[3];
            const bondValue = parseInt(args[4]);
            if (isNaN(bondValue) || bondValue < -100 || bondValue > 100) {
                return `Invalid bond value "${bondValue}". Bond value must be an integer between -100 and 100.`;
            }
            const character = engine.deObject.characters[characterId];
            const otherCharacter = engine.deObject.characters[otherCharacterId];
            if (!character) {
                return `Character "${characterId}" not found.`;
            }
            if (!otherCharacter) {
                return `Character "${otherCharacterId}" not found.`;
            }

            engine.getDEObject().utils.bonds.shiftBond(characterId, otherCharacterId, {
                [bondValueId]: bondValue,
            }, reason, true);

            return `The bond value from "${characterId}" towards "${otherCharacterId}" has been updated to ${bondValue} for reason: "${reason}".`;
        },
        help: "Sets the first bond value between two characters (by id). This is the value on the axis of friendship vs enmity, where -100 is an extreme enemy, 0 is neutral, and 100 is an extreme friend. Arguments are comma-separated.",
        cheat: true,
        args: ["<character id>", "<towards character id>", "<bond value [-100,100]>"],
    },
    "id": {
        run: async (engine, args) => {
            if (!engine.deObject) {
                throw new Error("DEngine not initialized");
            }
            if (args.length === 0) {
                return "Usage: /id <character name>";
            }
            const searchName = args.join(" ").trim();
            const results = [];
            for (const charId in engine.deObject.characters) {
                const character = engine.deObject.characters[charId];
                if (character.name.toLowerCase() === searchName.toLowerCase()) {
                    const state = engine.deObject.stateFor[charId];
                    const position = await engine.deObject.database.getCharacterLocationAndLocationSlot(charId);
                    const location = position.location ? `${position.location} (slot: ${position.locationSlot})` : "unplaced";
                    const status = state?.deadEnded ? " [DEAD ENDED]" : state?.dead ? " [DEAD]" : "";
                    results.push(`ID: ${charId}\n  Name: ${character.name}\n  Location: ${location}${status}`);
                }

                const believedName = engine.deObject.stateFor[charId]?.believedOwnName;
                if (believedName && believedName.toLowerCase() === searchName.toLowerCase() && believedName !== character.name) {
                    const state = engine.deObject.stateFor[charId];
                    const position = await engine.deObject.database.getCharacterLocationAndLocationSlot(charId);
                    const location = position.location ? `${position.location} (slot: ${position.locationSlot})` : "unplaced";
                    const status = state?.deadEnded ? " [DEAD ENDED]" : state?.dead ? " [DEAD]" : "";
                    results.push(`ID: ${charId}\n  Believed Name: ${believedName}\n  Location: ${location}${status}`);
                }
            }
            if (results.length === 0) {
                return `No characters found with name "${searchName}".`;
            }
            return `Characters matching "${searchName}":\n\n` + results.join("\n\n");
        },
        help: "Looks up all character IDs associated with a given character name, along with their current location in the world. Use this to find the id needed for other commands.",
        cheat: true,
        args: ["<character name>"],
    },
}