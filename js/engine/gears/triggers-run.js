/** @typedef {import('../index.js').DEngine} DEngine */
import { debug } from '../debug.js';
import { convertMessagesToSimpleList, getStoryFragment } from '../util/messages.js';
import { runQuestion } from './triggers-run-1.js';
import { runStateTriggers } from './triggers-run-2.js';
import { runBondTriggers } from './triggers-run-3.js';

export { runQuestion };

/**
 * @param {DEngine} engine
 * @param {DECompleteCharacterReference} character
 * @returns {Promise<{microInjections: string[], microVoices: DEVoiceDescription[]}>}
 */
export default async function runAllTriggersFor(engine, character) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    } else if (!engine.inferenceAdapter) {
        throw new Error("Inference adapter not initialized");
    } else if (!character.bondSystem) {
        throw new Error(`Character ${character.id} has no bondSystem defined.`);
    }

    const deObject = engine.getDEObject();
    const characterName = deObject.utils.templates.formatCharacterName(character, character);

    if (!debug.ENABLED_TRIGGERS) {
        return { microInjections: [], microVoices: [] };
    }

    const lastCycleMessagesInfo = await getStoryFragment(engine, character, {
        msgLimit: "ALL_UNPROCESSED_MESSAGES_UNTIL_FIRST_PROCESSED_MESSAGE",
        includeRejectedMessages: false,
        perspective: "character",
    });

    const systemPrompt = `You are an assistant and social dynamics analyst that helps analyze interactions involving ${characterName}.`;
    const objectiveQuestioningAgent = engine.inferenceAdapter.runQuestioningCustomAgentOn(
        "questions-run",
        {
            system: engine.inferenceAdapter.buildSystemPromptForQuestioningAgent(systemPrompt, [
                "The character might have been referred as its id " + JSON.stringify(character.id) + " in the story to analyze, as the id part of an <id:name> identifier, if the id is the same, the character is the same, make sure to check for that as well.",
            ], null),
            contextInfoBefore: null,
            messages: convertMessagesToSimpleList("objective", lastCycleMessagesInfo.messages),
            contextInfoAfter: null,
        },
    );
    const perceptionQuestioningAgent = engine.inferenceAdapter.runQuestioningCustomAgentOn(
        "questions-run",
        {
            system: engine.inferenceAdapter.buildSystemPromptForQuestioningAgent(systemPrompt, [
                "The character might have been referred as its id " + JSON.stringify(character.id) + " in the story to analyze, as the id part of an <id:name> identifier, if the id is the same, the character is the same, make sure to check for that as well.",
            ], null),
            contextInfoBefore: null,
            messages: convertMessagesToSimpleList("perception", lastCycleMessagesInfo.messages),
            contextInfoAfter: null,
        },
    );

    let initializedObjective = false;
    let initializedPerception = false;

    const initializeObjectiveAgent = async () => {
        if (initializedObjective) {
            return;
        }
        const ready = await objectiveQuestioningAgent.next();
        if (ready.done) {
            throw new Error("Failed to initialize questioning agent");
        }
        initializedObjective = true;
    }

    const initializePerceptionAgent = async () => {
        if (initializedPerception) {
            return;
        }
        const ready = await perceptionQuestioningAgent.next();
        if (ready.done) {
            throw new Error("Failed to initialize questioning agent");
        }
        initializedPerception = true;
    }

    const objectiveTriggers = character.triggers.filter(trigger => trigger.reality === "actual");
    const perceptionTriggers = character.triggers.filter(trigger => trigger.reality === "perceived");

    for (const trigger of objectiveTriggers) {
        await runQuestion(engine, character, trigger, {
            lastCycleMessagesInfo,
            questioningAgent: objectiveQuestioningAgent,
            initializeAgent: initializeObjectiveAgent,
        });
    }

    if (initializedObjective) {
        await objectiveQuestioningAgent.next(null);
        await objectiveQuestioningAgent.return();
    }

    for (const trigger of perceptionTriggers) {
        await runQuestion(engine, character, trigger, {
            lastCycleMessagesInfo,
            questioningAgent: perceptionQuestioningAgent,
            initializeAgent: initializePerceptionAgent,
        });
    }

    /** @type {import('./triggers-run-2.js').TriggerContext} */
    const context = {
        engine, character, deObject, characterName, lastCycleMessagesInfo,
        perceptionQuestioningAgent, initializePerceptionAgent,
        microInjections: [], microVoices: [], smallQuestionsCache: {},
    };

    await runStateTriggers(context);
    await runBondTriggers(context);

    if (initializedPerception) {
        await perceptionQuestioningAgent.next(null);
        await perceptionQuestioningAgent.return();
    }

    return {
        microInjections: context.microInjections,
        microVoices: context.microVoices,
    };
}
