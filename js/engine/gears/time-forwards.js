import { weightedRandomByLikelihood } from "../../util/random.js";
import { DEngine } from "../index.js";
import { gregorianClockSystem } from "../util/gregorian.js";
import { convertStoryFragmentToText, getStoryFragment } from "../util/messages.js";
import { debug } from "../debug.js";

/** @param {DEClockSystem} clock */
function timeUnits(clock) {
    return [
        { singularName: "second", pluralName: "seconds", lengthInSeconds: 1 },
        { singularName: "day", pluralName: "days", lengthInSeconds: clock.dayLengthInSeconds },
        { singularName: "year", pluralName: "years", lengthInSeconds: clock.yearLengthInSeconds },
        ...Object.values(clock.otherSubdivisions),
    ];
}

const gregorian = gregorianClockSystem();
const standardUnits = timeUnits(gregorian);

/** @param {DEClockSystem} clock */
function buildTimeResponse(clock) {
    const units = timeUnits(clock);
    /** @type {Map<string, bigint>} */
    const multipliers = new Map();
    const differences = [];
    const dayChanged = clock.dayLengthInSeconds !== gregorian.dayLengthInSeconds;
    const hours = units.find(unit => unit.singularName === "hour");
    for (const { singularName, pluralName, lengthInSeconds } of units) {
        if (!Number.isSafeInteger(lengthInSeconds) || lengthInSeconds < 1) {
            throw new Error(`Invalid length in seconds for ${singularName}: ${lengthInSeconds}`);
        }
        const seconds = BigInt(lengthInSeconds);
        for (const name of [singularName, pluralName]) {
            if (!name || name !== name.trim() || /[\r\n]/.test(name) ||
                (multipliers.has(name) && multipliers.get(name) !== seconds)) {
                throw new Error(`Invalid or ambiguous time unit: ${name}`);
            }
            multipliers.set(name, seconds);
        }

        const standard = standardUnits.find(unit => unit.singularName === singularName);
        if (standard?.lengthInSeconds !== lengthInSeconds || standard.pluralName !== pluralName ||
            (dayChanged && lengthInSeconds > Math.min(clock.dayLengthInSeconds, gregorian.dayLengthInSeconds))) {
            const days = lengthInSeconds / clock.dayLengthInSeconds;
            let equivalent = "";
            if (days > 1 && Number.isInteger(days)) {
                equivalent = ` = ${days} local days`;
            } else if (singularName === "day" && hours && lengthInSeconds % hours.lengthInSeconds === 0) {
                equivalent = ` = ${lengthInSeconds / hours.lengthInSeconds} local hours`;
            }
            differences.push(`1 ${singularName} (plural: ${pluralName}) = ${lengthInSeconds} seconds${equivalent}.`);
        }
    }

    const missing = standardUnits.filter(unit => !multipliers.has(unit.singularName));
    if (missing.length) differences.push(`Unavailable units: ${missing.map(unit => unit.pluralName).join(", ")}.`);
    if (differences.length) {
        differences.unshift("Use local units unless the story specifies otherwise. Differences from the Gregorian calendar:");
        differences.push(`Available units: ${units.map(unit => unit.pluralName).join(", ")}.`);
    }

    const alternatives = Array.from(multipliers.keys(), name => JSON.stringify(name)).join(" | ");
    const grammar = `root ::= "Time Passed: " NUMBER " " UNIT
NUMBER ::= [1-9] [0-9]*
UNIT ::= ${alternatives}`;

    /** @param {string} text */
    function parse(text) {
        const match = /^Time Passed: ([1-9][0-9]*) (.+)$/.exec(text.trim());
        const multiplier = match && multipliers.get(match[2]);
        if (!match || !multiplier) throw new Error(`Invalid time-forwards response: ${text}`);
        return BigInt(match[1]) * multiplier;
    }

    return { grammar, differences, parse };
}

/**
 * @param {DEngine} engine
 * @param {string} locationName
 * @param {DEStatefulLocation} location 
 * @param {DEStatefulLocation | null} parentLocation
 * @param {boolean} cascade
 */
export function rerollLocationWeather(engine, locationName, location, parentLocation, cascade = true) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    }

    if (!location.ownWeatherSystem || location.ownWeatherSystem.length === 0) {
        if (parentLocation) {
            location.internalState.currentWeather = parentLocation.internalState.currentWeather;
            location.internalState.currentWeatherHasBeenOngoingFor = parentLocation.internalState.currentWeatherHasBeenOngoingFor;

            // find every children locations and reroll their weather
            if (cascade) {
                for (const potentialChildLocationKey in engine.deObject.world.locations) {
                    const potentialChildLocation = engine.deObject.world.locations[potentialChildLocationKey];
                    if (potentialChildLocation.parent === locationName) {
                        rerollLocationWeather(engine, potentialChildLocationKey, potentialChildLocation, location, true);
                    }
                }
            }
        } else {
            throw new Error("Location has no own weather system and no parent location to inherit weather from.");
        }
    } else {
        let shouldHaveNewWeather = false;
        const currentWeather = location.internalState.currentWeather;
        if (!currentWeather) {
            shouldHaveNewWeather = true;
        } else {
            const weatherDuration = Number(location.internalState.currentWeatherHasBeenOngoingFor.inSeconds);
            const weatherSystemInfo = location.ownWeatherSystem.find(ws => ws.name === currentWeather);
            if (!weatherSystemInfo) {
                throw new Error(`Weather system info for current weather ${currentWeather} not found.`);
            }
            if (weatherDuration >= weatherSystemInfo.maxDurationInSeconds) {
                shouldHaveNewWeather = true;
            } else if (weatherDuration >= weatherSystemInfo.minDurationInSeconds) {
                const chanceToChange = (weatherDuration - weatherSystemInfo.minDurationInSeconds) / (weatherSystemInfo.maxDurationInSeconds - weatherSystemInfo.minDurationInSeconds);
                if (Math.random() < chanceToChange) {
                    shouldHaveNewWeather = true;
                }
            }
        }

        if (shouldHaveNewWeather) {
            // pick new weather
            const newWeatherSystem = weightedRandomByLikelihood(location.ownWeatherSystem);
            if (!newWeatherSystem) {
                throw new Error("Failed to pick new weather system. Are there any weather systems defined?");
            }
            location.internalState.currentWeather = newWeatherSystem.name;
            location.internalState.currentWeatherHasBeenOngoingFor = {
                inSeconds: 0n,
            };

            // find every children locations and reroll their weather
            if (cascade) {
                for (const potentialChildLocationKey in engine.deObject.world.locations) {
                    const potentialChildLocation = engine.deObject.world.locations[potentialChildLocationKey];
                    if (potentialChildLocation.parent === locationName) {
                        rerollLocationWeather(engine, potentialChildLocationKey, potentialChildLocation, location, true);
                    }
                }
            }
        }
    }
}

/**
 * @param {DEngine} engine 
 */
export function rerollWorldWeather(engine) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    }

    console.log("Rerolling world weather...");

    // find every top level location and reroll their weather
    for (const locationKey in engine.deObject.world.locations) {
        const location = engine.deObject.world.locations[locationKey];
        if (!location.parent) {
            rerollLocationWeather(engine, locationKey, location, null, true);
        }
    }
}

/**
 * @param {DEngine} engine 
 * @param {DETimeDurationDescription} timeForwards 
 */
function updateAllWeatherDurations(engine, timeForwards) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    }

    /**
     * @param {DEStatefulLocation} location 
     */
    const updateWeatherForLocation = (location) => {
        if (location.internalState.currentWeatherHasBeenOngoingFor) {
            location.internalState.currentWeatherHasBeenOngoingFor.inSeconds += timeForwards.inSeconds;
        }
    }

    for (const locationKey in engine.deObject.world.locations) {
        const location = engine.deObject.world.locations[locationKey];
        updateWeatherForLocation(location);
    }
}

/**
 * 
 * @param {DEngine} engine 
 * @param {DETimeDescription} time 
 */
export async function timeForwardsToNewTime(engine, time) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    }

    const currentTime = engine.deObject.currentTime;
    const difference = time.time - currentTime.time;

    engine.deObject.currentTime = time;

    const duration = { inSeconds: difference < 0n ? -difference : difference };
    updateAllWeatherDurations(engine, duration);
    rerollWorldWeather(engine);

    await engine.deObject.database.timeUntimedConversationMessages(time);
}

/**
 * @param {DEngine} engine 
 */
export default async function timeForwardsUsingUntimedMessages(engine) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    }
    if (!engine.inferenceAdapter) {
        throw new Error("Inference adapter not initialized");
    }

    if (!debug.ENABLED_TIME_FORWARD) {
        return [];
    }

    const userCharacter = engine.deObject.characters[engine.deObject.user];

    if (!userCharacter) {
        throw new Error("User character not found in engine.deObject.characters");
    }

    const userState = engine.deObject.stateFor[engine.deObject.user];

    if (!userState) {
        throw new Error("User character state not found in engine.deObject.stateFor");
    }

    // now this function is meant to be called every time a character sends a message and ends their talk turn
    // or when the story starts (and since the character shouldn't have spoken yet it will get everything since the beginning of time)
    const untimedFragmentsStoryMaster = (await getStoryFragment(engine, userCharacter, {
        includeRejectedMessages: false,
        msgLimit: "ALL_UNTIMED_MESSAGES_UNTIL_FIRST_TIMED_MESSAGE",
        asObservedBy: "story-master",
    }));

    const locationId = await engine.deObject.utils.world.currentLocation();
    const world = engine.deObject.world;
    const location = locationId ? world.locations[locationId] : null;
    const response = buildTimeResponse(location?.clockSystem ?? world.clockSystem ?? gregorian);
    const systemMessage = `You are an assistant and story analyst that estimates the elapsed time covered by the provided untimed story fragments.`;
    const systemPrompt = engine.inferenceAdapter.buildSystemPromptForQuestioningAgent(systemMessage, [
        "Respond with 'Time Passed: ' followed by a positive whole number and one natural unit, e.g. 'Time Passed: 8 seconds' or 'Time Passed: 3 days'. Preserve explicit jumps in their stated units when available. The engine converts your answer to seconds.",
        ...response.differences,
        "Estimate the total elapsed time across all provided untimed fragments. Background descriptions establish context and do not imply additional elapsed time unless an action or time jump actually occurs.",
        "Account for the time needed to speak dialogue aloud: use roughly 2 to 3 spoken words per second, plus pauses, gasps, and other actions. A multiword sentence normally takes several seconds, not 1 second. Do not count speaker labels, formatting tags, or narration as spoken words.",
        "Add durations for sequential actions. For simultaneous actions, count their overlapping time only once. Respect explicit durations and time jumps in the story.",
        "Choose a realistic whole-number duration based on the events, rather than choosing 1 by default or varying the answer arbitrarily. A single brief sound or instantaneous action can take 1 second.",
        "If the story fragment does not provide enough information to determine the time passed, give a rough estimate regardless.",
    ], null);
    const timePassedGenerator = engine.inferenceAdapter.runQuestioningCustomAgentOn(
        "time-forwards",
        {
            system: systemPrompt,
            contextInfoBefore: null,
            messages: convertStoryFragmentToText(engine.getDEObject(), "objective-no-perception-info", untimedFragmentsStoryMaster),
            contextInfoAfter: null,
        }
    );

    const timePassedResponse = await timePassedGenerator.next();
    if (timePassedResponse.done) {
        throw new Error("Failed to prime time-forwards agent.");
    }

    const nextQuestion = `How much time elapsed across these untimed story fragments, including the time needed to speak the dialogue and perform the actions? Complete the Time Passed answer with only a whole number and its time unit.`;

    const answer = await timePassedGenerator.next({
        maxCharacters: 100,
        maxParagraphs: 1,
        maxSafetyCharacters: 100,
        nextQuestion: nextQuestion,
        stopAt: ["\n"],
        stopAfter: [],
        reasoningEffort: "none",
        grammar: response.grammar,
    });

    // Ensure the generator is properly closed.
    await timePassedGenerator.next(null);
    if (answer.done || !answer.value || !answer.value.text) {
        throw new Error("Failed to get a valid response from time-forwards agent.");
    }

    console.log(`Time-Forwards: Time passed response from time-forwards agent: ${answer.value.text.trim()}`);

    const totalSeconds = response.parse(answer.value.text);

    const timeNow = { time: engine.deObject.currentTime.time + totalSeconds };
    if (BigInt.asIntN(64, timeNow.time) !== timeNow.time) {
        throw new RangeError("Time advance exceeds the signed 64-bit timestamp range.");
    }
    console.log(`Time-Forwards: Moving time forward by ${totalSeconds} seconds based on untimed messages.`);
    engine.deObject.currentTime = timeNow;

    // reroll world weather
    const currentWeatherAtLocation = location?.internalState.currentWeather;

    updateAllWeatherDurations(engine, { inSeconds: totalSeconds });
    rerollWorldWeather(engine);

    const newWeatherAtLocation = location?.internalState.currentWeather;
    if (locationId && currentWeatherAtLocation !== newWeatherAtLocation) {
        console.log(`Time-Forwards: Weather at ${locationId} changed from ${currentWeatherAtLocation} to ${newWeatherAtLocation} after time advanced.`);
        if (userState.conversationId) {
            const fragments = [
                "The weather at ",
                {
                    foundAs: /** @type {"locations"} */ ("locations"),
                    identifiers: [locationId],
                    type: /** @type {"identifier"} */ ("identifier"),
                    text: engine.deObject.world.locations[locationId].name,
                },
                " has changed from " + currentWeatherAtLocation + " to " + newWeatherAtLocation + ".",
            ];
            await engine.deObject.utils.conversations.addMessageToConversation(userState.conversationId, {
                canOnlyBeSeenByCharacters: null,
                characterId: null,
                content: [
                    {
                        id: crypto.randomUUID(),
                        type: "narration",
                        objectiveFragments: fragments,
                    }
                ],
                emotion: null,
                emotionalRange: [],
                isCharacter: false,
                isRejectedMessage: false,
                isStoryMasterMessage: true,
                metadata: {},
            });
        }
    }

    await engine.deObject.database.timeUntimedConversationMessages(timeNow);
}
