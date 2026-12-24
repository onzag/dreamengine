import { convertMessagesToSimpleList, getHistory } from "../util/messages.js";

const jsonStringGrammar = String.raw`string ::= "\"" ([^"\\\x00-\x1f] | "\\" (["\\/bfnrt] | "u" [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F]))* "\""`;

const ownNameGrammar = `root ::= "null" | string
${jsonStringGrammar}`;

const nameDisclosuresGrammar = String.raw`
root ::= "[" ws (disclosure (ws "," ws disclosure)*)? ws "]"
disclosure ::= "{" ws "\"fragment\"" ws ":" ws number ws "," ws "\"characterId\"" ws ":" ws string ws "," ws "\"learnerId\"" ws ":" ws string ws "," ws "\"name\"" ws ":" ws string ws "," ws "\"nickname\"" ws ":" ws boolean ws "," ws "\"assignedNotTold\"" ws ":" ws boolean ws "}"
boolean ::= "true" | "false"
number ::= [1-9] [0-9]*
${jsonStringGrammar}
ws ::= [ \t\n\r]*
`.trim();

/**
 * Records names acquired by conversation participants during the latest unprocessed story fragment.
 * @param {import("../index.js").DEngine} engine
 */
export default async function learnNames(engine) {
    const { deObject, inferenceAdapter } = engine;
    if (!deObject || !inferenceAdapter) {
        throw new Error("Name learning requires an initialized engine and inference adapter.");
    }

    const history = getHistory(engine, deObject.characters[deObject.user], {
        perspective: "average-observer",
    });
    /** @type {Map<string, import("../util/messages.js").DEObjectMessageGeneratorResult[]>} */
    const fragmentsByConversation = new Map();
    /** @type {import("../util/messages.js").DEObjectMessageGeneratorResult[]} */
    const previousMessages = [];
    try {
        let entry = await history.next();
        for (; !entry.done && !entry.value.processed; entry = await history.next(true)) {
            const fragment = entry.value;
            if (fragment.conversationId && fragment.id) {
                const fragments = fragmentsByConversation.get(fragment.conversationId) || [];
                fragments.push(fragment);
                fragmentsByConversation.set(fragment.conversationId, fragments);
            }
        }
        // A proposal and its acceptance can fall on opposite sides of a turn boundary.
        const conversationId = entry.done ? null : entry.value.conversationId;
        const current = conversationId && fragmentsByConversation.get(conversationId);
        if (current && current[0].conversationParticipants.some(id => deObject.stateFor[id]?.believedOwnName === null)) {
            while (!entry.done && entry.value.processed && entry.value.conversationId === conversationId) {
                previousMessages.unshift(entry.value);
                if (previousMessages.length === 4) {
                    break;
                }
                entry = await history.next(true);
            }
        }
    } finally {
        await history.return();
    }
    if (fragmentsByConversation.size === 0) {
        return;
    }

    const system = inferenceAdapter.buildSystemPromptForQuestioningAgent(
        "You analyze the last story fragment for instances where a character learns or chooses a name for someone else in the story.",
        [
            "Count self-introductions and identifications by a third party, even when the person being identified is absent. Count someone discovering an identification on their own if the story establishes that they made the connection.",
            "Consider spoken dialogue, sign language, writing, notes, name tags, labeled pictures and other in-world ways a name can be conveyed. For example, pointing out a portrait of oneself labeled Dema can teach its viewer the name Dema.",
            "Speaker labels and names supplied by the narrator are reference metadata or information for the reader. A greeting followed by narration that Dema scratches his head teaches nobody a name. Treat a name in a reference as conveyed only if the surrounding action or words make clear that a character actually heard, read, saw, or otherwise understood it as someone's name.",
            "Record only participants who could perceive and connect the name to the person. Consider who was addressed, who overheard or saw the disclosure, and any restrictions on who could perceive it. A participant may fail to learn the name even when present. Never record the identified character as learning their own name.",
            'Copy the name as conveyed, including false names, aliases, nicknames, and titles used as names. If Dema says "Call me Robert", record Robert for Dema. Mark nicknames and titles as nickname: true and given names, including false given names, as nickname: false. Omit generic descriptions and identifications that cannot be tied to a specific character ID.',
            'Set assignedNotTold to true only for the participant who decides what to call someone, through dialogue or narrated choice. If Ana tells a dog "I will call you Bob", record Ana as learnerId, the dog as characterId and Bob as name, even if the dog already has a name, ignores her or objects. The dog need not adopt Bob.',
            'Set assignedNotTold to false for anyone learning an existing name, including by discovery, and for bystanders learning a name someone else assigns. "Call me Bob" teaches listeners a name with assignedNotTold false. A suggestion or question alone is not a decision.',
            "Treat the character list as reference data for resolving IDs only. Its labels do not establish that any character learned a name, and must not replace the name actually conveyed.",
            'Return a JSON array with one object per learner and name, in story order. Use the exact keys in this order: fragment (the numbered fragment where the learner acquired the name), characterId (who the name identifies), learnerId (who learned or chose it), name, nickname (boolean), assignedNotTold (boolean). Return [] if nobody learned or chose a name.',
        ],
        null,
    );
    const characters = Object.values(deObject.characters);
    const characterIds = new Set(characters.map(character => character.id));
    const characterReferences = characters.map(({ id, name }) => JSON.stringify([id, name])).join("\n");

    for (const fragments of [...fragmentsByConversation.values()].reverse()) {
        fragments.reverse();
        const participants = new Set(fragments[0].conversationParticipants.filter(id => characterIds.has(id)));
        if (participants.size === 0) {
            continue;
        }
        const messages = fragments.flatMap((fragment, index) => {
            const label = `[Fragment ${index + 1}]`;
            return convertMessagesToSimpleList(engine.getDEObject(), "objective", [{ ...fragment, unprocessed: true }], null)
                .map(message => ({ ...message, message: label + "\n" + message.message }));
        });
        if (messages.length === 0) {
            continue;
        }

        /**
         * @param {string} gear
         * @param {string} prompt
         * @param {string} contextInfoBefore
         * @param {typeof messages} story
         * @param {string} nextQuestion
         * @param {string} grammar
         */
        const ask = async (gear, prompt, contextInfoBefore, story, nextQuestion, grammar) => {
            const agent = inferenceAdapter.runQuestioningCustomAgentOn(gear, {
                system: prompt,
                contextInfoBefore,
                messages: story,
                contextInfoAfter: null,
                remarkUnprocessedMessagesForAnalysis: true,
            });
            try {
                if ((await agent.next()).done) {
                    throw new Error(`Failed to prime ${gear} agent.`);
                }
                const answer = await agent.next({
                    nextQuestion, grammar,
                    maxCharacters: 0,
                    maxParagraphs: 0,
                    maxSafetyCharacters: 12000,
                    stopAt: [],
                    stopAfter: [],
                });
                if (answer.done) {
                    throw new Error(`${gear} agent finished without an answer.`);
                }
                return JSON.parse(answer.value.text);
            } finally {
                await agent.return();
            }
        };

        const disclosures = await ask("name-learn", system,
            `Conversation participant IDs: ${[...participants].join(", ")}\n\nCharacter reference list (ID and story label):\n${characterReferences}`,
            messages,
            "Who, if anyone, learned or chose a name or nickname for someone else in the last story fragment, and what name did each participant learn or choose?",
            nameDisclosuresGrammar,
        );
        if (!Array.isArray(disclosures)) {
            throw new Error("Name-learn agent did not return an array of disclosures.");
        }

        for (const id of participants) {
            const state = deObject.stateFor[id];
            if (state?.believedOwnName !== null) {
                continue;
            }
            const ownSystem = inferenceAdapter.buildSystemPromptForQuestioningAgent(
                "Determine whether the specified character, who has forgotten their name or never had one, now accepts a name as their own.",
                [
                    "Look for the character's own recognition or adoption in dialogue or narration in the last story fragment. They may remember a name, believe one they discover or are given, or invent one on the spot. It need not be historically true.",
                    'Someone saying "Your name is now X" alone is insufficient. Silence, uncertainty, rejection, a temporary cover story, and speaker or narrator labels do not establish acceptance.',
                    "Accept the first natural sign of identification without requiring speech or repeated confirmation. A baby smiling in response to hearing their mother name them or an animal answering to a new name can be enough.",
                    "Use earlier messages only to resolve context. Return the single primary name they accept as a JSON string, or null if acceptance or the name itself is unclear. Never invent a name for them.",
                ],
                null,
            );
            const context = previousMessages.filter(message => message.conversationId === fragments[0].conversationId)
                .map(message => ({ ...message, unprocessed: false }));
            const authors = fragments.map((fragment, index) =>
                `${index + 1} = ${fragment.storyMaster ? "Story Master" : fragment.characterId}`);
            const name = await ask("own-name-learn", ownSystem,
                `Character ID: ${id} (species: ${deObject.characters[id].species})\nFragment authors by ID: ${authors.join(", ")}`,
                [...convertMessagesToSimpleList(engine.getDEObject(), "objective", context, null), ...messages],
                `What name, if any, has character ${id} come to believe is their own in the last story fragment?`,
                ownNameGrammar,
            );
            if (state.believedOwnName === null && typeof name === "string" && name.trim()) {
                state.believedOwnName = name.trim();
            }
        }

        const validDisclosures = disclosures.filter(disclosure => {
            if (!disclosure || !Number.isInteger(disclosure.fragment) ||
                !characterIds.has(disclosure.characterId) ||
                !participants.has(disclosure.learnerId) || disclosure.learnerId === disclosure.characterId ||
                typeof disclosure.name !== "string" || !disclosure.name.trim() || typeof disclosure.nickname !== "boolean" ||
                typeof disclosure.assignedNotTold !== "boolean") {
                return false;
            }
            return Boolean(fragments[disclosure.fragment - 1]);
        });

        for (const { learnerId, characterId, name: reportedName, nickname, assignedNotTold } of validDisclosures.sort((a, b) => a.fragment - b.fragment)) {
            const bonds = deObject.bonds[learnerId];
            if (!bonds) {
                continue;
            }
            
            const existingBondFromSource = deObject.bonds[learnerId].list.find(b => b.towards === characterId);
            const bond = existingBondFromSource || deObject.utils.bonds.getBondTowards(learnerId, characterId);
            if (!existingBondFromSource) {
                deObject.bonds[learnerId].list.push(bond);
            }
            const name = reportedName.trim();
            const knownNames = bond.knowsAs ??= [];
            if (!knownNames.some(known => known.name.trim().toLowerCase() === name.toLowerCase())) {
                knownNames.push({ name, nickname, assignedNotTold, primary: knownNames.length === 0 });
            }
        }
    }
}
