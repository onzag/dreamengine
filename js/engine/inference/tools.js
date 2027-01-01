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
    const characterNameFormatted = `<${perspective.ownId}:${perspective.ownNameDefinite}>`;
    return {
        // check_knowledge_of_species: {
        //     description: "Check if " + characterNameFormatted + " knows about a specific species.",
        //     parameters: {
        //         "species": {
        //             type: "string",
        //             description: "The species to check the character's knowledge about"
        //         },
        //     },
        // },
        // check_knowledge_of: {
        //     description: "Check if " + characterNameFormatted + " knows about a specific topic, concept or item. Use this tool to verify the character's knowledge before asking them to provide information or perform actions related to that topic.",
        //     parameters: {
        //         "topics": {
        //             type: "array",
        //             description: "The topics or concepts to check the character's knowledge about"
        //         },
        //         "items": {
        //             type: "array",
        //             description: "The items to check the character's knowledge about",
        //         },
        //     }
        // },
        search_in_memory: {
            description: "Search the memory of " + characterNameFormatted + " for relevant information about the story or beliefs. Use this tool to retrieve information that can inform your next action or response, to search about a character use the optimized search_in_memory_about_character tool instead.",
            parameters: {
                "query": {
                    type: "string",
                    description: "The query to search the memory of " + characterNameFormatted
                },
                "type": {
                    type: "string",
                    description: "Use species-belief for knowledge about other characters' species and belief for general knowledge.",
                    enum: [
                        "belief",
                        "species-belief",
                        "event",
                        "promise",
                    ],
                },
            },
            requiredParameters: ["query"],
            fn: (params) => {
                const query = params.query;
                // TODO implement this properly
                const specificBehaviour = typeof character.memorySystem.interactions.noMemories === "string" ? character.memorySystem.interactions.noMemories : character.memorySystem.interactions.noMemories({
                    char: character,
                });
                const knowsOwnName = perspective.ownNameIsUnknown ? characterNameFormatted + " does not even know their own name. " : "However " + characterNameFormatted + " knows their own name as " + perspective.ownName + " which seems to be a contradiction but they do know their name. ";
                return "There are no memories stored about " + JSON.stringify(query) + ", in fact " + characterNameFormatted + " has no memories whatsoever of anything ever occurring and they are aware of it. " + knowsOwnName + specificBehaviour;
            },
        },
        search_in_memory_about_character: {
            description: "Search the memory of " + characterNameFormatted + " for relevant information about another character in the story. Use this tool to retrieve information that can inform your next action or response.",
            parameters: {
                "other_character_id": {
                    type: "string",
                    description: "The unique identifier of the other character in the story for which you want to retrieve information from " + characterNameFormatted + "'s memory"
                },
                "query": {
                    type: "string",
                    description: "The query to search the memory of " + characterNameFormatted + " about the other character, might be omitted if you want to search for the most relevant information about the other character in general"
                },
            },
            requiredParameters: ["other_character_id"],
            fn: async (params) => {
                const otherCharacterId = params.other_character_id;
                const query = params.query;

                const specificBehaviourNoGeneralMemories = async () => typeof character.memorySystem.interactions.noMemories === "string" ? character.memorySystem.interactions.noMemories : await character.memorySystem.interactions.noMemories({
                    char: character,
                });

                const bond = DE.utils.bonds.getBondTowards(character, DE.characters[otherCharacterId]);
                const nameByBondSystem = character.bondSystem.relationshipName ? await character.bondSystem.relationshipName(bond.bondValue, character, DE.characters[otherCharacterId]) : null;

                const bondType = character.bondSystem.bondGraduation(bond.bondValue);
                const hasADevelopedBond = bondType !== "strangerBad" && bondType !== "strangerGood" && bondType !== "strangerNeutral";

                const specificBehaviourNoMemoriesAboutCharacter = async () => typeof character.memorySystem.interactions.noMemoriesButBond === "string" ? character.memorySystem.interactions.noMemoriesButBond : await character.memorySystem.interactions.noMemoriesButBond({
                    char: character,
                    other: DE.characters[otherCharacterId],
                    otherFamilyRelation: bond.seesAsFamilyRelation,
                    otherRelationship: bond.relationshipNameOverride || nameByBondSystem,
                });

                const existing = perspective.perspectiveCharacters.find(c => c.characterId === otherCharacterId) || perspective.rememberedCharacters.find(c => c.characterId === otherCharacterId);
                const characterNameFormatted = `<${perspective.ownId}:${perspective.ownNameDefinite}>`;
                const otherNameFormatted = existing ? `<${existing.characterId}:${existing.nameDefinite}>` : `<${otherCharacterId}:Unknown Character>`;

                const knowsOwnName = perspective.ownNameIsUnknown ? characterNameFormatted + " does not even know their own name. " : "However " + characterNameFormatted + " knows their own name as " + perspective.ownName + " which seems to be a contradiction but they do know their name. ";

                if (hasADevelopedBond) {
                    const developedBondName = bondType.split(/(?=[A-Z])/).join(" ").toLowerCase();
                    const noMemoriesAboutAnythingEver = true;
                    if (!noMemoriesAboutAnythingEver) {
                        return "There are no relevant memories stored about " + JSON.stringify(otherNameFormatted) + ", " + characterNameFormatted + " has no memories whatsoever of anything regarding " + otherNameFormatted + ". Yet somehow they have a " + developedBondName + " bond towards the character which is a contradiction. How do they feel they know this character but remember nothing about it? " + await specificBehaviourNoMemoriesAboutCharacter();
                    }

                    return "There are no relevant memories stored about " + JSON.stringify(otherNameFormatted) + ", " + characterNameFormatted + " has no memories whatsoever of anything regarding anything ever occurring and they are aware of it. Yet somehow they have a " + developedBondName + " bond towards the character which is a contradiction. How do they feel they know this character but remember nothing about anything? " + knowsOwnName + await specificBehaviourNoMemoriesAboutCharacter() + "." + await specificBehaviourNoGeneralMemories();
                } else {
                    const noMemoriesAboutAnythingEver = true;
                    if (noMemoriesAboutAnythingEver) {
                        return "There are no relevant memories stored about " + JSON.stringify(otherNameFormatted) + ", which is reasonable since they are a stranger, however " + characterNameFormatted + " has no memories whatsoever of anything ever occurring and they are aware of it. Is " + JSON.stringify(otherNameFormatted) + " truly a stranger? Or do they know something about the situation? " + knowsOwnName + await specificBehaviourNoGeneralMemories();
                    }

                    return "There are no memories stored about " + JSON.stringify(otherNameFormatted) + ", which is reasonable since they are a stranger";
                }
            }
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
