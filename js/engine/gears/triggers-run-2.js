// State apologies and completion tracking; shared trigger context.
import { runQuestion } from "./triggers-run-1.js";

/**
 * Shared state for one character's trigger cycle.
 * @typedef {Object} TriggerContext
 * @property {import('../index.js').DEngine} engine
 * @property {DECompleteCharacterReference} character
 * @property {DEObject} deObject
 * @property {string} characterName
 * @property {DEStoryFragment} lastCycleMessagesInfo
 * @property {DEQuestionAgentGeneratorResponse} perceptionQuestioningAgent
 * @property {() => Promise<void>} initializePerceptionAgent
 * @property {string[]} microInjections
 * @property {DEVoiceDescription[]} microVoices
 * @property {Record<string, boolean>} smallQuestionsCache
 */

/** @param {TriggerContext} context */
export async function runStateTriggers(context) {
    const {
        engine, character, deObject, characterName, lastCycleMessagesInfo,
        perceptionQuestioningAgent, initializePerceptionAgent, microInjections, smallQuestionsCache,
    } = context;

    const characterNameCapitalized = deObject.utils.templates.formatCharacterName(character, character, { type: "definite", capitalize: true });

    for (const stateForCharacter of deObject.stateFor[character.id].states) {
        if (stateForCharacter.causes) {
            for (const cause of stateForCharacter.causes) {
                let removed = false;
                if (cause.causant?.type === "character") {
                    if (!lastCycleMessagesInfo.mentionedCharacters.includes(cause.causant.id)) {
                        continue; // skip causants that are not relevant
                    }
                    const causantCharacter = deObject.characters[cause.causant.id];
                    const causantName = causantCharacter
                        ? deObject.utils.templates.formatCharacterName(causantCharacter, character)
                        : `<${cause.causant.id}:Unknown Character>`;
                    if (cause.causant.apologizable) {
                        const question = "Has " + causantName + " apologized to " + characterName + " for causing them to become " + stateForCharacter.state + ": " + JSON.stringify(characterName + " " + cause.description) + " (done by " + causantName + ")?";
                        if (!smallQuestionsCache[question]) {
                            await runQuestion(engine, character, {
                                reality: "perceived",
                                type: "yes_no",
                                question: () => ({ question }),
                                /**
                                 * @param {boolean} answer 
                                 */
                                onValue: async (answer) => {
                                    smallQuestionsCache[question] = answer;
                                },
                            }, {
                                lastCycleMessagesInfo,
                                questioningAgent: perceptionQuestioningAgent,
                                initializeAgent: initializePerceptionAgent,
                            });
                        }

                        if (smallQuestionsCache[question]) {
                            const apologySuccessful = Math.random() < cause.causant.apologizable;
                            if (apologySuccessful) {
                                microInjections.push(characterNameCapitalized + " accepted the apology from " + causantName + " for causing them to become " + stateForCharacter.state);
                                stateForCharacter.causes = stateForCharacter.causes.filter(c => c !== cause);
                                removed = true;
                            } else {
                                microInjections.push(characterNameCapitalized + " did not accept the apology from " + causantName + " for causing them to become " + stateForCharacter.state);
                            }
                        }
                    }
                }

                if (!removed) {
                    // More?
                }
            }
        }
    }
}
