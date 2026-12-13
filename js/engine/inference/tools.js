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
 * @returns {DEInferenceTools}
 */
export function getToolsForObjectiveAgent(DE) {
    return {
    };
}

/**
 * @param {DEObject} DE
 * @param {DEPerspective} perspective
 * @returns {DEInferenceTools}
 */
export function getToolsForPerspective(DE, perspective) {
    const character = DE.characters[perspective.ownId];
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
                // TODO implement this properly
                const specificBehaviour = typeof character.memorySystem.interactions.noMemories === "string" ? character.memorySystem.interactions.noMemories : character.memorySystem.interactions.noMemories({
                    char: character,
                });
                return "There are no memories stored about " + JSON.stringify(query) + ", in fact " + characterNameFormatted + " has no memories whatsoever of anything ever occurring and they are aware of it. " + specificBehaviour; 
            },
        },
        // TODO get_physical_comparison_with
        // TODO get_outcome_of_trying_to_get_inside_of_item
        // TODO get_outcome_of_trying_to_get_ontop_of_item
        // TODO get_outcome_of_trying_to_carry_item
        // TODO get_outcome_of_trying_to_wear_item
        // TODO get_outcome_of_trying_to_carry_character
        // TODO get_outcome_of_getting_ontop_of_character
        get_combat_assessment_with: {
            description: "Get a detailed assessment of the combat capabilities of " + characterNameFormatted + " and how they would fare against another character in the story, including their strengths, weaknesses, and potential outcomes of a confrontation. This information is useful for understanding the dynamics of combat between characters.",
            parameters: {
                "other_character_id": {
                    type: "string",
                    description: "The unique identifier of the other character in the story for which you want to retrieve combat assessment with " + characterNameFormatted
                },
            },
            requiredParameters: ["other_character_id"],
            fn: (params) => {
                /** @type {string} */
                const otherCharacterId = params.other_character_id;
                const existing = perspective.perspectiveCharacters.find(c => c.characterId === otherCharacterId);

                if (!existing) {
                    const existingMemory = perspective.rememberedCharacters.find(c => c.characterId === otherCharacterId);
                    if (existingMemory) {
                        return existingMemory.relationship.combatDynamics;
                    }
                } else {
                    return existing.relationship.combatDynamics;
                }

                const isEvenReal = DE.characters[otherCharacterId];
                if (isEvenReal) {
                    return "No relationship information found for " + characterNameFormatted + " with character ID: " + otherCharacterId + ". The character exists in the story, but there is no recorded relationship information between them.";
                }

                return "No relationship information found for " + characterNameFormatted + " with character ID: " + otherCharacterId + ". The character does not even exist in the story.";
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
                        return "#" + existingMemory.relationship.all.title + "\n\n" + existingMemory.relationship.all.info;
                    }
                } else {
                    return "#" + existing.relationship.all.title + "\n\n" + existing.relationship.all.info;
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
