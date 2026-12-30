import { convertStoryFragmentToText, getStoryFragment } from "../util/messages.js";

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

/** @param {DEConversationMessageDialogueFragment[]} fragments */
function dialogueWords(fragments) {
    return fragments.filter(part => part.type === "dialogue" &&
        part.fragments.some(piece => (typeof piece === "string" ? piece : piece.text).trim()));
}

/** @param {DEStoryFragment["messages"][number]["content"]} content */
function dialogueOnly(content) {
    return content.filter(part => part.type === "dialogue").map(part => ({
        ...part,
        objectiveFragments: dialogueWords(part.objectiveFragments),
        perceivedFragments: part.perceivedFragments && dialogueWords(part.perceivedFragments),
    })).filter(part => part.objectiveFragments.length);
}

/** @param {string} value */
function normalizeDescription(value) {
    return value.trim().toLowerCase().replace(/\s+/g, " ").replace(/^(?:the|an?) /, "");
}

/** @param {DEStoryFragment["messages"][number]} message @param {string} learnerId @param {string} name */
function heardName(message, learnerId, name) {
    const content = message.perspectiveContent[learnerId]?.content ?? message.content;
    const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${escaped}(?![\\p{L}\\p{M}\\p{N}_])`, "iu");
    for (const part of content) {
        if (part.type !== "dialogue") continue;
        for (const run of part.perceivedFragments ?? part.objectiveFragments) {
            if (run.type !== "dialogue") continue;
            const words = run.fragments.map(piece => typeof piece === "string" ? piece : piece.text).join("");
            if (pattern.test(words)) return true;
        }
    }
    return false;
}

/**
 * Records names acquired by conversation participants during the latest unprocessed story fragment.
 * @param {import("../index.js").DEngine} engine
 */
export default async function learnNames(engine) {
    const { deObject, inferenceAdapter } = engine;
    if (!deObject || !inferenceAdapter) {
        throw new Error("Name learning requires an initialized engine and inference adapter.");
    }

    // The fragment's conversingCharacters combines conversations. Keep each roster separate.
    /** @type {Map<string, string[]>} */
    const participantsByConversation = new Map();
    let contextCount = 0;
    const story = await getStoryFragment(engine, deObject.characters[deObject.user], {
        asObservedBy: "story-master",
        msgLimit: "CUSTOM",
        customMsgLimitFunction({ conversationId, conversationParticipants, id, processed }) {
            if (!processed) {
                if (conversationId && id) {
                    participantsByConversation.set(conversationId, conversationParticipants);
                }
                return { shouldAddMessage: Boolean(conversationId && id), shouldStopAddingMessages: false };
            }

            // A proposal and its acceptance can fall on opposite sides of a turn boundary.
            const participants = conversationId && participantsByConversation.get(conversationId);
            const include = !!participants && participants.some(id => deObject.stateFor[id]?.believedOwnName === null);
            if (include) {
                contextCount++;
            }
            return { shouldAddMessage: include, shouldStopAddingMessages: !include || contextCount === 4 };
        },
    });
    if (!participantsByConversation.size) {
        return;
    }
    const system = inferenceAdapter.buildSystemPromptForQuestioningAgent(
        "Identify names explicitly communicated or assigned in the latest spoken or signed dialogue.",
        [
            "Require a self-introduction, a third party telling someone a name, or a speaker explicitly assigning a name. The person named can be absent.",
            "For each person, exclude their own unknownName, species and speciesType, with or without an article. These labels describe that person and do not establish a name or nickname.",
            "Count a nickname or title only when the dialogue explicitly presents it as what someone is called. A greeting, question, suggestion or passing reference alone does not qualify.",
            "Use only words in the numbered dialogue. Never infer a name from narration, actions, thoughts, speaker labels, perception notes or the character list. In <id:words> only the words after the colon are dialogue. The marker links a reference to an ID and does not imply naming.",
            "Record only participants who understood the disclosure and connected it to the correct ID. Respect perception restrictions. Never record the identified character as learning their own name.",
            "Copy the exact name from the dialogue, including aliases and false names. Use nickname true for nicknames and titles used as names, false for given names.",
            "Set assignedNotTold true only for the speaker who explicitly assigns someone else a name. The recipient need not agree. Use false for listeners, including those hearing a self-introduction.",
            'Return a JSON array with one object per learner and name, in story order. Use the exact keys in this order: fragment (the numbered fragment where the learner acquired the name), characterId (who the name identifies), learnerId (who learned or chose it), name, nickname (boolean), assignedNotTold (boolean). Return [] if nobody learned or chose a name.',
        ],
        null,
    );
    const characters = Object.values(deObject.characters);
    const characterIds = new Set(characters.map(character => character.id));
    const characterReferences = characters.map(({ id, name }) => JSON.stringify([id, name])).join("\n");

    for (const [conversationId, roster] of [...participantsByConversation].reverse()) {
        const conversation = story.messages.filter(message => message.conversationId === conversationId);
        const current = conversation.filter(message => message.unprocessed);
        const participants = new Set(roster.filter(id => characterIds.has(id)));
        if (participants.size === 0) {
            continue;
        }
        const needsOwnName = [...participants].some(id => deObject.stateFor[id]?.believedOwnName === null);
        // Only other people's names require a dialogue disclosure. Keep the full
        // scene for personal recognition, including private thoughts and actions.
        const fragments = current.map(message => ({
            ...message,
            content: dialogueOnly(message.content),
            perspectiveContent: Object.fromEntries(Object.entries(message.perspectiveContent).map(([id, view]) =>
                [id, { ...view, content: dialogueOnly(view.content) }])),
        })).filter(message => message.content.length);
        if (!fragments.length && !needsOwnName) continue;

        /** @param {DEStoryFragment["messages"]} source */
        const numbered = source => source.flatMap((fragment, index) =>
            convertStoryFragmentToText(deObject, "objective", { ...story, messages: [fragment] })
                .map(message => ({ ...message, message: `[Fragment ${index + 1}]\n${message.message}` })));
        const messages = numbered(fragments);
        const descriptions = [...participants].map(id => {
            const { unknownName, species, speciesType } = deObject.characters[id];
            return JSON.stringify({ id, unknownName, species, speciesType });
        }).join("\n");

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

        const disclosures = messages.length ? await ask("name-learn", system,
            `Conversation participant IDs: ${[...participants].join(", ")}\n\nParticipant descriptions (exclude as names, including with "the"):\n${descriptions}\n\nCharacter reference list (ID and story label):\n${characterReferences}`,
            messages,
            "Which names were explicitly told or given in this dialogue, and who learned or assigned each one? Return [] for descriptions or mentions alone.",
            nameDisclosuresGrammar,
        ) : [];
        if (!Array.isArray(disclosures)) {
            throw new Error("Name-learn agent did not return an array of disclosures.");
        }

        const ownMessages = needsOwnName ? [
            ...convertStoryFragmentToText(deObject, "objective", {
                ...story, messages: conversation.filter(message => !message.unprocessed),
            }),
            ...numbered(current),
        ] : [];
        for (const id of participants) {
            const state = deObject.stateFor[id];
            if (state?.believedOwnName !== null) continue;
            const ownSystem = inferenceAdapter.buildSystemPromptForQuestioningAgent(
                "Determine whether the specified character, who has forgotten their name or never had one, now accepts a name as their own.",
                [
                    "Consider only what the character could perceive. Look for the character's own recognition or adoption in their own private thoughts, dialogue, or narration of their reactions in the last story fragment. No spoken disclosure is required. They may remember a name, believe one they discover or are given, or invent one on the spot. It need not be historically true.",
                    'Someone saying "Your name is now X" alone is insufficient. Silence, uncertainty, rejection, a temporary cover story, and speaker or narrator labels do not establish acceptance.',
                    "Accept the first natural sign of identification without requiring speech or repeated confirmation. A baby smiling in response to hearing their mother name them or an animal answering to a new name can be enough.",
                    "Use earlier messages only to resolve context. Return the single primary name they accept as a JSON string, or null if acceptance or the name itself is unclear. Never invent a name for them.",
                ],
                null,
            );
            const authors = current.map((fragment, index) =>
                `${index + 1} = ${fragment.storyMaster ? "Story Master" : fragment.characterId}`);
            const name = await ask("own-name-learn", ownSystem,
                `Character ID: ${id} (species: ${deObject.characters[id].species})\nFragment authors by ID: ${authors.join(", ")}`,
                ownMessages,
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
            const { unknownName, species, speciesType } = deObject.characters[disclosure.characterId];
            const name = normalizeDescription(disclosure.name);
            if ([unknownName, species, speciesType].some(label => label && normalizeDescription(label) === name)) return false;
            const fragment = fragments[disclosure.fragment - 1];
            return fragment && (!disclosure.assignedNotTold || fragment.characterId === disclosure.learnerId) &&
                heardName(fragment, disclosure.learnerId, disclosure.name);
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
