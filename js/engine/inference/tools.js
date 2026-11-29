/**
 * @typedef {{
 *   grammar?: string,
 *   maxParagraphs?: number,
 *   maxCharacters?: number,
 *   maxCharactersCutOnDot?: boolean,
 *   stopAt?: string[],
 *   stopAfter?: string[]
 * }} ResponseConstraints
 */

// The caller supplies this result after deciding what the character should write.
export const nextStepTool = {
    name: "get_next_step",
    description: "Call once when you are ready to write. The tool returns the instruction for your next assistant reply. Follow that instruction and end your turn.",
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
};

/**
 * @param {DEObject} DE
 * @param {DEPerspective} perspective
 * @returns {DEInferenceTools}
 */
export function getToolsForPerspective(DE, perspective) {
    const characterNameFormatted = `<${perspective.ownId}:${perspective.ownName}>`;
    return {
        search_in_memory: {
            description: "Search the memory of " + characterNameFormatted + " for relevant information about the story, characters, or beliefs. Use this tool to retrieve information that can inform your next action or response.",
            parameters: {
                "query": {
                    type: "string",
                    description: "The query to search the memory of " + characterNameFormatted
                },
            },
            requiredParameters: ["query"],
            fn: (params) => {
                const query = params.query;
                // TODO implement this
                return "There are no memories stored about " + JSON.stringify(query) + ", in fact " + characterNameFormatted + " has no memories whatsoever of anything ever occurring and they are aware of it, they know they have no past events, history or experiences, no knowledge or beliefs; they just began to exist right now";
            },
        },
        get_details_of_relationship: {
            description: "Get more information about the relationships of " + characterNameFormatted + " with another character in the story, this information is useful for understanding intimacy dynamics, emotional connections, and social context between characters",
            parameters: {
                "other_character_id": {
                    type: "string",
                    description: "The unique identifier of the other character in the story for which you want to retrieve relationship details with " + characterNameFormatted
                },
            },
            requiredParameters: ["other_character_id"],
            fn: (params) => {
                /**
                 * @type {string}
                 */
                const otherCharacterId = params.other_character_id;
                const existing = perspective.perspectiveCharacters.find(c => c.characterId === otherCharacterId);
                if (!existing) {
                    const existingMemory = perspective.rememberedCharacters.find(c => c.characterId === otherCharacterId);
                    if (existingMemory) {
                        return existingMemory.relationship.all;
                    }
                } else {
                    return existing.relationship.all;
                }

                const isEvenReal = DE.characters[otherCharacterId];
                if (isEvenReal) {
                    return "No relationship information found for " + characterNameFormatted + " with character ID: " + otherCharacterId + ". The character exists in the story, but there is no recorded relationship information between them.";
                }

                return "No relationship information found for " + characterNameFormatted + " with character ID: " + otherCharacterId + ". The character does not even exist in the story.";
            }
        }
    };
}
