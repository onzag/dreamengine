/**
 * Gear that calculates state changes for a character based on recent interactions.
 */

import { debug } from "../debug.js";
import { DEngine } from "../index.js";
import { yesNoGrammar } from "../util/grammar.js";
import { convertMessagesToSimpleList, getStoryFragment } from "../util/messages.js";

// /**
//  * 
//  * @param {DEngine} engine 
//  * @param {DECompleteCharacterReference} character 
//  * @param {string[]} conversingCharacters
//  * @param {string | null} lastPerspectiveId
//  * @returns {Promise<void>}
//  */
// async function updateAllStrangerBonds(engine, character, conversingCharacters, lastPerspectiveId) {
//     if (!engine.deObject) {
//         throw new Error("DEngine not initialized");
//     }
//     if (!character.bonds) {
//         throw new Error(`Character ${character.name} has no bonds defined.`);
//     }

//     if (!lastPerspectiveId) {
//         // cannot find the perspective, so we cannot check for stranger bonds
//         console.warn(`No last perspective ID provided for character ${character.name}, skipping stranger bond updates.`);
//         return;
//     }

//     const perspectiveOfCharacter = await engine.deObject.database.getPerspectiveById(lastPerspectiveId);

//     if (!perspectiveOfCharacter) {
//         // cannot find the perspective, so we cannot check for stranger bonds
//         console.warn(`Perspective with ID ${lastPerspectiveId} not found for character ${character.name}, skipping stranger bond updates.`);
//         return;
//     }

//     const allBondsExisting = engine.deObject.bonds[character.id].active.map(bond => bond.towards)
//         .concat(engine.deObject.bonds[character.id].ex.map(bond => bond.towards));

//     const forgottenBonds = allBondsExisting.filter(bondCharacterId =>
//         !conversingCharacters.includes(bondCharacterId) &&
//         !perspectiveOfCharacter.rememberedCharacters.find(c => c.characterId === bondCharacterId) &&
//         !perspectiveOfCharacter.perspectiveCharacters.find(c => c.characterId === bondCharacterId && c.perceptionForm !== "invisible")
//     );

//     engine.deObject.bonds[character.id].active = engine.deObject.bonds[character.id].active.filter(b => forgottenBonds.indexOf(b.towards) === -1);
//     engine.deObject.bonds[character.id].ex = engine.deObject.bonds[character.id].ex.filter(b => forgottenBonds.indexOf(b.towards) === -1);

//     const strangerBonds = engine.deObject.bonds[character.id].active.filter(bond => bond.stranger);

//     for (const bond of strangerBonds) {
//         if (character.bonds.strangerBreakawayBondWeightAbsolute) {
//             if (Math.abs(bond.bond) > Math.abs(character.bonds.strangerBreakawayBondWeightAbsolute)) {
//                 console.log(`Removing stranger bond from ${character.name} towards ${bond.towards} because the bond weight ${bond.bond} is above the absolute breakaway threshold ${character.bonds.strangerBreakawayBondWeightAbsolute}.`);
//                 bond.stranger = false;
//                 continue;
//             }
//         }

//         const characterInPerspectiveOrMemory = perspectiveOfCharacter.perspectiveCharacters.find(c => c.characterId === bond.towards) ||
//             perspectiveOfCharacter.rememberedCharacters.find(c => c.characterId === bond.towards);

//         if (characterInPerspectiveOrMemory && characterInPerspectiveOrMemory.timeSpentTogetherTotal.inMinutes > character.bonds.strangerBreakawayTimeMinutes) {
//             console.log(`Removing stranger bond from ${character.name} towards ${bond.towards} because the time spent together ${characterInPerspectiveOrMemory.timeSpentTogetherTotal.inMinutes} minutes exceeds the breakaway threshold ${character.bonds.strangerBreakawayTimeMinutes} minutes.`);
//             bond.stranger = false;
//         }
//     }
// }

/**
 * @param {DEngine} engine
 * @param {DECompleteCharacterReference} character
 */
export default async function calculateBondsChange(engine, character) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    } else if (!engine.inferenceAdapter) {
        throw new Error("Inference adapter not initialized");
    } else if (!character.bondSystem) {
        throw new Error(`Character ${character.id} has no bondSystem defined.`);
    }

    if (!debug.ENABLED_BOND_CHANGE) {
        return;
    }

    const allUnprocessedMessages = (await getStoryFragment(engine, character, {
        includeRejectedMessages: false,
        msgLimit: "ALL_UNPROCESSED_MESSAGES_UNTIL_FIRST_PROCESSED_MESSAGE",
        perspective: "character",
    }));

    const deObject = engine.getDEObject();

    const systemPrompt = `You are an assistant and social dynamics analyst that helps analyze interactions involving ${deObject.utils.templates.formatCharacterName(character)}.`;
    const questioningAgent = engine.inferenceAdapter.runQuestioningCustomAgentOn(
        "questions-run",
        {
            system: engine.inferenceAdapter.buildSystemPromptForQuestioningAgent(systemPrompt, [
                "The character might have been referred as its id " + JSON.stringify(character.id) + " in the story to analyze, as the id part of an <id:name> identifier, if the id is the same, the character is the same, make sure to check for that as well.",
            ], null),
            contextInfoBefore: null,
            messages: convertMessagesToSimpleList(
                engine.deObject,
                "perception",
                allUnprocessedMessages.messages,
                character.id
            ),
            contextInfoAfter: null,
        },
    );

    let primed = false;
    const prime = async () => {
        if (primed) {
            return;
        }
        primed = true;
        const ready = await questioningAgent.next();
        if (ready.done) {
            throw new Error("Questioning agent finished unexpectedly while priming.");
        }
    };

    for (const interactedCharacterId of allUnprocessedMessages.mentionedCharacters) {
        // TODO call the bond system bond updater default
    }

    if (primed) {
        // end the generator
        await questioningAgent.next(null);
    }

    await engine.informDEObjectUpdated();

    engine.inform("info", `Finished updating bonds from ${character.name} towards other characters.`);
}
