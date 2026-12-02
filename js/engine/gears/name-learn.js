import { convertMessagesToSimpleList, getHistory } from "../util/messages.js";

const nameDisclosuresGrammar = String.raw`
root ::= "[" ws (disclosure (ws "," ws disclosure)*)? ws "]"
disclosure ::= "{" ws "\"fragment\"" ws ":" ws number ws "," ws "\"characterId\"" ws ":" ws string ws "," ws "\"learnerId\"" ws ":" ws string ws "," ws "\"name\"" ws ":" ws string ws "," ws "\"nickname\"" ws ":" ws ("true" | "false") ws "}"
number ::= [1-9] [0-9]*
string ::= "\"" ([^"\\\x00-\x1f] | "\\" (["\\/bfnrt] | "u" [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F]))* "\""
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
    try {
        for (let entry = await history.next(); !entry.done && !entry.value.processed; entry = await history.next(true)) {
            const fragment = entry.value;
            if (fragment.conversationId && fragment.id) {
                const fragments = fragmentsByConversation.get(fragment.conversationId) || [];
                fragments.push(fragment);
                fragmentsByConversation.set(fragment.conversationId, fragments);
            }
        }
    } finally {
        await history.return();
    }
    if (fragmentsByConversation.size === 0) {
        return;
    }

    const system = inferenceAdapter.buildSystemPromptForQuestioningAgent(
        "You analyze the last story fragment for instances where a character learns a name for someone in the story.",
        [
            "Count self-introductions and identifications by a third party, even when the person being identified is absent. Count someone discovering an identification on their own if the story establishes that they made the connection.",
            "Consider spoken dialogue, sign language, writing, notes, name tags, labeled pictures and other in-world ways a name can be conveyed. For example, pointing out a portrait of oneself labeled Dema can teach its viewer the name Dema.",
            "Speaker labels and names supplied by the narrator are reference metadata or information for the reader. A greeting followed by narration that Dema scratches his head teaches nobody a name. Treat a name in a reference as conveyed only if the surrounding action or words make clear that a character actually heard, read, saw, or otherwise understood it as someone's name.",
            "Record only participants who could perceive and connect the name to the person. Consider who was addressed, who overheard or saw the disclosure, and any restrictions on who could perceive it. A participant may fail to learn the name even when present. Never record the identified character as learning their own name.",
            'Copy the name as conveyed, including false names, aliases, nicknames, and titles used as names. If Dema says "Call me Robert", record Robert for Dema. Mark nicknames and titles as nickname: true and given names, including false given names, as nickname: false. Omit generic descriptions and identifications that cannot be tied to a specific character ID.',
            "Treat the character list as reference data for resolving IDs only. Its labels do not establish that any character learned a name, and must not replace the name actually conveyed.",
            'Return a JSON array with one object per learner and name, in story order. Use the exact keys in this order: fragment (the numbered fragment where the learner acquired the name), characterId (who the name identifies), learnerId (who learned it), name, nickname (boolean). Return [] if nobody learned a name.',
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
            return convertMessagesToSimpleList("objective", [{ ...fragment, unprocessed: true }])
                .map(message => ({ ...message, message: label + "\n" + message.message }));
        });
        if (messages.length === 0) {
            continue;
        }

        const agent = inferenceAdapter.runQuestioningCustomAgentOn("name-learn", {
            system,
            contextInfoBefore: `Conversation participant IDs: ${[...participants].join(", ")}\n\nCharacter reference list (ID and story label):\n${characterReferences}`,
            messages,
            contextInfoAfter: null,
            remarkUnprocessedMessagesForAnalysis: true,
        });
        let disclosures;
        try {
            const ready = await agent.next();
            if (ready.done) {
                throw new Error("Failed to prime name-learn agent.");
            }
            const answer = await agent.next({
                nextQuestion: "Who, if anyone, learned a name or nickname for a character in the last story fragment, and what name did each learner acquire?",
                grammar: nameDisclosuresGrammar,
                maxCharacters: 0,
                maxParagraphs: 0,
                maxSafetyCharacters: 12000,
                stopAt: [],
                stopAfter: [],
            });
            if (answer.done) {
                throw new Error("Name-learn agent finished without an answer.");
            }
            disclosures = JSON.parse(answer.value.text);
            if (!Array.isArray(disclosures)) {
                throw new Error("Name-learn agent did not return an array of disclosures.");
            }
        } finally {
            await agent.return();
        }

        const validDisclosures = disclosures.filter(disclosure => {
            if (!disclosure || !Number.isInteger(disclosure.fragment) ||
                !characterIds.has(disclosure.characterId) ||
                !participants.has(disclosure.learnerId) || disclosure.learnerId === disclosure.characterId ||
                typeof disclosure.name !== "string" || !disclosure.name.trim() || typeof disclosure.nickname !== "boolean") {
                return false;
            }
            return Boolean(fragments[disclosure.fragment - 1]);
        });

        for (const { learnerId, characterId, name: reportedName, nickname } of validDisclosures.sort((a, b) => a.fragment - b.fragment)) {
            const bonds = deObject.bonds[learnerId];
            if (!bonds) {
                continue;
            }
            let bond = bonds.active.find(b => b.towards === characterId) || bonds.ex.find(b => b.towards === characterId);
            if (!bond) {
                bond = {
                    towards: characterId,
                    bond: 0,
                    bond2: 0,
                    createdAt: deObject.currentTime,
                    knowsAs: [],
                    seesAs: null,
                    stranger: true,
                    believesDead: false,
                    undoableShifts: {},
                };
                bonds.active.push(bond);
            }
            const name = reportedName.trim();
            const knownNames = bond.knowsAs ??= [];
            if (!knownNames.some(known => known.name.trim().toLowerCase() === name.toLowerCase())) {
                knownNames.push({ name, nickname, primary: knownNames.length === 0 });
            }
        }
    }
}
