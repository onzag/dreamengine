/**
 * @param {DEObject} DE
 * @param {DEPerspective} perspective
 * @return {DEInferenceTools}
 */
export function getToolsForPerspective(DE, perspective) {
    const characterNameFormatted = `<${perspective.ownId}:${perspective.ownName}>`;

    return {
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
    }
}